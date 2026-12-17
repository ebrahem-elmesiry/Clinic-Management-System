-- ============================================================
-- Clinic Management System
-- Migration 0003: trusted RPC + server-side business rules
--
-- Goal:
--   Every sensitive write is a SECURITY DEFINER function in this
--   file. The browser can call a function only through a real
--   session (auth.uid()), and each function re-checks:
--     - login
--     - profiles.role
--     - profiles.is_active
--     - ownership / assignment
--
--   service_role is used only for Supabase Auth admin operations
--   (create auth user), never in the browser.
--
-- NOT in this migration:
--   RLS (0002), auth wiring, UI.
-- ============================================================

-- ------------------------------------------------------------
-- Internal helpers
-- All helpers are SECURITY DEFINER and revoked from clients.
-- ------------------------------------------------------------

-- Actor context: profile data + the matching patient/doctor row id.
CREATE TYPE public.actor_context AS (
  id uuid,
  name text,
  role text,
  is_active boolean,
  patient_id uuid,
  doctor_id uuid
);

-- Returns the current actor after checking login, is_active and role.
-- p_roles = NULL means any active role.
-- patient_id is set only for patients; doctor_id is set only for doctors.
CREATE OR REPLACE FUNCTION public._require_actor(
  p_roles text[] DEFAULT ARRAY['patient', 'doctor', 'admin']::text[]
)
RETURNS public.actor_context
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_actor public.actor_context;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'AUTH_REQUIRED|You must sign in first';
  END IF;

  SELECT *
  INTO v_profile
  FROM public.profiles
  WHERE id = v_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'AUTH_REQUIRED|No profile exists for this account';
  END IF;

  IF NOT v_profile.is_active THEN
    RAISE EXCEPTION USING MESSAGE = 'ACCOUNT_DISABLED|This account is disabled';
  END IF;

  IF p_roles IS NOT NULL AND NOT (v_profile.role = ANY (p_roles)) THEN
    RAISE EXCEPTION USING MESSAGE = 'FORBIDDEN|You do not have permission to perform this action';
  END IF;

  v_actor.id := v_profile.id;
  v_actor.name := v_profile.name;
  v_actor.role := v_profile.role;
  v_actor.is_active := v_profile.is_active;

  IF v_profile.role = 'patient' THEN
    SELECT p.id
    INTO v_actor.patient_id
    FROM public.patients p
    WHERE p.profile_id = v_profile.id;
  ELSIF v_profile.role = 'doctor' THEN
    SELECT d.id
    INTO v_actor.doctor_id
    FROM public.doctors d
    WHERE d.profile_id = v_profile.id;
  END IF;

  RETURN v_actor;
END;
$$;

CREATE OR REPLACE FUNCTION public._get_clinic()
RETURNS public.clinic
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clinic public.clinic;
BEGIN
  SELECT *
  INTO v_clinic
  FROM public.clinic
  ORDER BY created_at
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|Clinic settings are not configured';
  END IF;

  RETURN v_clinic;
END;
$$;

-- Validates a new bookable slot against clinic working days and hours.
-- Returns the clinic row so the caller can reuse duration/buffer/timezone.
CREATE OR REPLACE FUNCTION public._assert_bookable_time(
  p_date date,
  p_start_time time
)
RETURNS public.clinic
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clinic public.clinic;
  v_now timestamp;
  v_day text;
BEGIN
  v_clinic := public._get_clinic();
  v_now := now() AT TIME ZONE v_clinic.timezone;

  IF p_date < v_now::date
     OR (p_date = v_now::date AND p_start_time <= v_now::time) THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|You cannot book an appointment in the past';
  END IF;

-- Extract the day of the week from p_date and convert its number into a day name.
-- Example: 0 -> sunday, 1 -> monday.
  v_day := CASE extract(dow FROM p_date)::int
    WHEN 0 THEN 'sunday'
    WHEN 1 THEN 'monday'
    WHEN 2 THEN 'tuesday'
    WHEN 3 THEN 'wednesday'
    WHEN 4 THEN 'thursday'
    WHEN 5 THEN 'friday'
    WHEN 6 THEN 'saturday'
  END;

  IF NOT (v_day = ANY (v_clinic.working_days)) THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|The clinic is closed on this day';
  END IF;

  IF p_start_time < v_clinic.opening_time
     OR (p_date + p_start_time + make_interval(mins => v_clinic.duration))
        > (p_date + v_clinic.closing_time) THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|The selected time is outside clinic working hours';
  END IF;

  RETURN v_clinic;
END;
$$;

-- Doctor slots need the buffer, patient slots do not.
CREATE OR REPLACE FUNCTION public._assert_slot_available(
  p_doctor_id uuid,
  p_patient_id uuid,
  p_date date,
  p_start_time time,
  p_duration integer,
  p_buffer integer,
  p_ignore_appointment_id uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_end timestamp := p_date + p_start_time + make_interval(mins => p_duration);
  v_start timestamp := p_date + p_start_time;
  v_buffer interval := make_interval(mins => p_buffer);
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.appointments a
    WHERE a.doctor_id = p_doctor_id
      AND a.date = p_date
      AND a.status <> 'cancelled'
      AND (p_ignore_appointment_id IS NULL OR a.id <> p_ignore_appointment_id)
      AND v_start < (p_date + a.end_time) + v_buffer
      AND v_end + v_buffer > (p_date + a.start_time)
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'SLOT_TAKEN|This appointment slot is no longer available';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.appointments a
    WHERE a.patient_id = p_patient_id
      AND a.date = p_date
      AND a.status <> 'cancelled'
      AND (p_ignore_appointment_id IS NULL OR a.id <> p_ignore_appointment_id)
      AND v_start < (p_date + a.end_time)
      AND v_end > (p_date + a.start_time)
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'SLOT_TAKEN|You already have another appointment at this time';
  END IF;
END;
$$;

-- One recipient. Missing preference row means enabled.
-- Inactive recipients are skipped.
CREATE OR REPLACE FUNCTION public._notify_profile(
  p_profile_id uuid,
  p_type text,
  p_message text,
  p_appointment_id uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_category text;
BEGIN
  IF p_profile_id IS NULL THEN
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = p_profile_id
      AND is_active = true
  ) THEN
    RETURN;
  END IF;

  v_category := CASE
    WHEN p_type IN ('appointment_created', 'appointment_cancelled', 'follow_up_created')
      THEN 'appointments'
    WHEN p_type = 'patient_registered'
      THEN 'user_registration'
    WHEN p_type IN ('medicine_updated', 'medicine_disabled')
      THEN 'medicine'
  END;

  IF EXISTS (
    SELECT 1
    FROM public.notification_preferences
    WHERE user_id = p_profile_id
      AND notification_type = v_category
      AND enabled = false
  ) THEN
    RETURN;
  END IF;

  INSERT INTO public.notifications (profile_id, type, message, appointment_id)
  VALUES (p_profile_id, p_type, p_message, p_appointment_id);
END;
$$;

CREATE OR REPLACE FUNCTION public._notify_admins(
  p_type text,
  p_message text,
  p_appointment_id uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_admin_id uuid;
BEGIN
  SELECT id
  INTO v_admin_id
  FROM public.profiles
  WHERE role = 'admin'
    AND is_active = true
  ORDER BY created_at, id
  LIMIT 1;

  PERFORM public._notify_profile(v_admin_id, p_type, p_message, p_appointment_id);
END;
$$;

-- ------------------------------------------------------------
-- Appointments
-- ------------------------------------------------------------

-- Shared appointment creation used by create_appointment (regular)
-- and complete_visit (follow_up). The caller checks login/role/ownership.
-- No row lock for concurrent requests: see "Future improvements".
CREATE OR REPLACE FUNCTION public._book_appointment(
  p_patient_id uuid,
  p_doctor_id uuid,
  p_specialty_id uuid,
  p_date date,
  p_start_time time,
  p_reason text,
  p_type text,
  p_parent_appointment_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_specialty public.specialties;
  v_doctor public.doctors;
  v_clinic public.clinic;
  v_end_time time;
  v_appointment_id uuid;
BEGIN
  v_clinic := public._assert_bookable_time(p_date, p_start_time);

  SELECT *
  INTO v_specialty
  FROM public.specialties
  WHERE id = p_specialty_id;

  IF NOT FOUND OR v_specialty.is_active = false THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|This specialty is not available';
  END IF;

  SELECT d.*
  INTO v_doctor
  FROM public.doctors d
  JOIN public.profiles p ON p.id = d.profile_id
  WHERE d.id = p_doctor_id
    AND p.is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'NOT_FOUND|This doctor is not available';
  END IF;

  IF v_doctor.specialty_id <> p_specialty_id THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|The specialty does not match the doctor';
  END IF;

  v_end_time := p_start_time + make_interval(mins => v_clinic.duration);

  -- Checks EVERY existing non-cancelled appointment in the slot
  -- (the current appointment is never ignored).
  PERFORM public._assert_slot_available(
    p_doctor_id,
    p_patient_id,
    p_date,
    p_start_time,
    v_clinic.duration,
    v_clinic.buffer_time
  );

  INSERT INTO public.appointments (
    patient_id,
    doctor_id,
    specialty_id,
    date,
    start_time,
    end_time,
    type,
    status,
    reason,
    appointment_price,
    parent_appointment_id
  )
  VALUES (
    p_patient_id,
    p_doctor_id,
    p_specialty_id,
    p_date,
    p_start_time,
    v_end_time,
    p_type,
    'confirmed',
    p_reason,
    CASE
      WHEN p_type = 'follow_up' THEN v_specialty.follow_up_price
      ELSE v_specialty.consultation_price
    END,
    p_parent_appointment_id
  )
  RETURNING id INTO v_appointment_id;

  RETURN v_appointment_id;
END;
$$;

DROP FUNCTION IF EXISTS public.create_appointment(uuid, uuid, date, time, text);

CREATE OR REPLACE FUNCTION public.create_appointment(
  p_specialty_id uuid,
  p_date date,
  p_start_time time,
  p_reason text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.actor_context;
  v_doctor_id uuid;
  v_doctor_profile_id uuid;
  v_appointment_id uuid;
BEGIN
  v_actor := public._require_actor(ARRAY['patient']);

  IF v_actor.patient_id IS NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|No patient profile exists for this account';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.specialties
    WHERE id = p_specialty_id
      AND is_active = true
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|This specialty is not available';
  END IF;

  SELECT d.id
  INTO v_doctor_id
  FROM public.doctors d
  JOIN public.profiles p ON p.id = d.profile_id
  WHERE d.specialty_id = p_specialty_id
    AND p.is_active = true;

  IF v_doctor_id IS NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'NOT_FOUND|No active doctor is available for this specialty';
  END IF;

  v_appointment_id := public._book_appointment(
    v_actor.patient_id,
    v_doctor_id,
    p_specialty_id,
    p_date,
    p_start_time,
    p_reason,
    'regular',
    NULL
  );

  PERFORM public._notify_profile(
    v_actor.id,
    'appointment_created',
    format(
      'Your appointment is confirmed on %s at %s',
      to_char(p_date, 'YYYY-MM-DD'),
      to_char(p_start_time, 'HH24:MI')
    ),
    v_appointment_id
  );

  SELECT profile_id
  INTO v_doctor_profile_id
  FROM public.doctors
  WHERE id = v_doctor_id;

  PERFORM public._notify_profile(
    v_doctor_profile_id,
    'appointment_created',
    format('A new appointment was booked by patient %s', v_actor.name),
    v_appointment_id
  );

  PERFORM public._notify_admins(
    'appointment_created',
    'A new appointment was created',
    v_appointment_id
  );

  RETURN v_appointment_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_appointment(
  p_appointment_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.actor_context;
  v_appointment public.appointments;
  v_patient_profile_id uuid;
  v_doctor_profile_id uuid;
  v_reason text;
BEGIN
  v_actor := public._require_actor();

  SELECT *
  INTO v_appointment
  FROM public.appointments
  WHERE id = p_appointment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'NOT_FOUND|Appointment not found';
  END IF;

  IF v_actor.role = 'patient' THEN
    IF v_appointment.patient_id IS DISTINCT FROM v_actor.patient_id THEN
      RAISE EXCEPTION USING MESSAGE = 'FORBIDDEN|This appointment does not belong to you';
    END IF;

    IF v_appointment.status <> 'confirmed' THEN
      RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|This appointment cannot be cancelled in its current state';
    END IF;

    v_reason := 'PATIENT_CANNOT_ATTEND';

  ELSIF v_actor.role = 'doctor' THEN
    IF v_appointment.doctor_id IS DISTINCT FROM v_actor.doctor_id THEN
      RAISE EXCEPTION USING MESSAGE = 'FORBIDDEN|This appointment does not belong to you';
    END IF;

    IF v_appointment.status NOT IN ('confirmed', 'in_progress') THEN
      RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|This appointment cannot be cancelled in its current state';
    END IF;

    v_reason := 'PATIENT_NO_SHOW';

  ELSIF v_actor.role = 'admin' THEN
    IF v_appointment.status NOT IN ('confirmed', 'in_progress') THEN
      RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|This appointment cannot be cancelled in its current state';
    END IF;

    IF COALESCE(trim(p_reason), '') = '' THEN
      RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|Cancellation reason is required';
    END IF;

    v_reason := trim(p_reason);

    IF v_reason NOT IN ('PATIENT_NO_SHOW', 'DOCTOR_NO_SHOW') THEN
      RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|Cancellation reason is not allowed';
    END IF;

  ELSE
    RAISE EXCEPTION USING MESSAGE = 'FORBIDDEN|You do not have permission to perform this action';
  END IF;

  UPDATE public.appointments
  SET status = 'cancelled',
      cancellation_reason = v_reason,
      cancelled_by = v_actor.id,
      cancelled_at = now()
  WHERE id = p_appointment_id;

  SELECT profile_id
  INTO v_patient_profile_id
  FROM public.patients
  WHERE id = v_appointment.patient_id;

  SELECT profile_id
  INTO v_doctor_profile_id
  FROM public.doctors
  WHERE id = v_appointment.doctor_id;

  -- Recipients exclude the user who cancelled.
  IF v_patient_profile_id IS DISTINCT FROM v_actor.id THEN
    PERFORM public._notify_profile(
      v_patient_profile_id,
      'appointment_cancelled',
      format(
        'The appointment on %s at %s was cancelled',
        to_char(v_appointment.date, 'YYYY-MM-DD'),
        to_char(v_appointment.start_time, 'HH24:MI')
      ),
      v_appointment.id
    );
  END IF;

  IF v_doctor_profile_id IS DISTINCT FROM v_actor.id THEN
    PERFORM public._notify_profile(
      v_doctor_profile_id,
      'appointment_cancelled',
      format(
        'The appointment on %s at %s was cancelled',
        to_char(v_appointment.date, 'YYYY-MM-DD'),
        to_char(v_appointment.start_time, 'HH24:MI')
      ),
      v_appointment.id
    );
  END IF;

  IF v_actor.role <> 'admin' THEN
    PERFORM public._notify_admins(
      'appointment_cancelled',
      'An appointment was cancelled',
      v_appointment.id
    );
  END IF;
END;
$$;

-- Start is allowed from the slot start until (not including) its end.
CREATE OR REPLACE FUNCTION public.start_appointment(
  p_appointment_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.actor_context;
  v_appointment public.appointments;
  v_clinic public.clinic;
  v_now timestamp;
BEGIN
  v_actor := public._require_actor(ARRAY['doctor']);

  SELECT *
  INTO v_appointment
  FROM public.appointments
  WHERE id = p_appointment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'NOT_FOUND|Appointment not found';
  END IF;

  IF v_appointment.doctor_id IS DISTINCT FROM v_actor.doctor_id THEN
    RAISE EXCEPTION USING MESSAGE = 'FORBIDDEN|This appointment does not belong to you';
  END IF;

  IF v_appointment.status <> 'confirmed' THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|This appointment cannot be started in its current state';
  END IF;

  v_clinic := public._get_clinic();
  v_now := now() AT TIME ZONE v_clinic.timezone;

  IF v_now >= (v_appointment.date + v_appointment.end_time) THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|This appointment time has already ended';
  END IF;

  IF v_now < (v_appointment.date + v_appointment.start_time) THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|You cannot start the appointment before its time';
  END IF;

  UPDATE public.appointments
  SET status = 'in_progress'
  WHERE id = p_appointment_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_visit(
  p_appointment_id uuid,
  p_diagnosis text,
  p_doctor_notes text DEFAULT NULL,
  p_vitals jsonb DEFAULT NULL,
  p_medicine jsonb DEFAULT NULL,
  p_follow_up jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.actor_context;
  v_appointment public.appointments;
  v_clinic public.clinic;
  v_now timestamp;
  v_visit_id uuid;
  v_parent_visit_id uuid;
  v_item jsonb;
  v_follow_date date;
  v_follow_start time;
  v_follow_id uuid;
  v_patient_profile_id uuid;
BEGIN
  v_actor := public._require_actor(ARRAY['doctor']);

  IF p_diagnosis IS NULL OR length(trim(p_diagnosis)) = 0 THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|Diagnosis is required';
  END IF;

  SELECT *
  INTO v_appointment
  FROM public.appointments
  WHERE id = p_appointment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'NOT_FOUND|Appointment not found';
  END IF;

  IF v_appointment.doctor_id IS DISTINCT FROM v_actor.doctor_id THEN
    RAISE EXCEPTION USING MESSAGE = 'FORBIDDEN|This appointment does not belong to you';
  END IF;

  IF v_appointment.status <> 'in_progress' THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|You must start the appointment before completing the visit';
  END IF;

  v_clinic := public._get_clinic();
  v_now := now() AT TIME ZONE v_clinic.timezone;

  IF v_now > (v_appointment.date + v_appointment.end_time) THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|This appointment time has already ended';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.visits WHERE appointment_id = p_appointment_id
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|This visit has already been recorded';
  END IF;

  IF v_appointment.type = 'follow_up'
     AND v_appointment.parent_appointment_id IS NOT NULL THEN
    SELECT id
    INTO v_parent_visit_id
    FROM public.visits
    WHERE appointment_id = v_appointment.parent_appointment_id;
  END IF;

  INSERT INTO public.visits (
    appointment_id,
    parent_visit_id,
    diagnosis,
    doctor_notes,
    visit_date
  )
  VALUES (
    p_appointment_id,
    v_parent_visit_id,
    trim(p_diagnosis),
    NULLIF(trim(COALESCE(p_doctor_notes, '')), ''),
    v_now
  )
  RETURNING id INTO v_visit_id;

  IF p_vitals IS NOT NULL
     AND jsonb_typeof(p_vitals) = 'object'
     AND p_vitals <> '{}'::jsonb THEN
    INSERT INTO public.vitals (
      visit_id,
      temperature,
      blood_pressure,
      blood_sugar,
      weight,
      blood_type
    )
    VALUES (
      v_visit_id,
      NULLIF(p_vitals ->> 'temperature', '')::numeric,
      NULLIF(trim(p_vitals ->> 'blood_pressure'), ''),
      NULLIF(p_vitals ->> 'blood_sugar', '')::numeric,
      NULLIF(p_vitals ->> 'weight', '')::numeric,
      NULLIF(trim(p_vitals ->> 'blood_type'), '')
    );
  END IF;

  IF p_medicine IS NOT NULL AND jsonb_typeof(p_medicine) = 'array' THEN
    FOR v_item IN SELECT value FROM jsonb_array_elements(p_medicine)
    LOOP
      IF COALESCE(trim(v_item ->> 'name'), '') = ''
         OR COALESCE(trim(v_item ->> 'dosage'), '') = ''
         OR COALESCE(trim(v_item ->> 'frequency'), '') = ''
         OR COALESCE(trim(v_item ->> 'duration'), '') = '' THEN
        RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|Medicine details are incomplete';
      END IF;

      INSERT INTO public.medicine (
        visit_id,
        name,
        dosage,
        frequency,
        duration,
        instructions
      )
      VALUES (
        v_visit_id,
        trim(v_item ->> 'name'),
        trim(v_item ->> 'dosage'),
        trim(v_item ->> 'frequency'),
        trim(v_item ->> 'duration'),
        NULLIF(trim(COALESCE(v_item ->> 'instructions', '')), '')
      );
    END LOOP;
  END IF;

  UPDATE public.appointments
  SET status = 'completed'
  WHERE id = p_appointment_id;

  IF p_follow_up IS NOT NULL
     AND jsonb_typeof(p_follow_up) = 'object'
     AND p_follow_up <> '{}'::jsonb THEN
    v_follow_date := (p_follow_up ->> 'date')::date;
    v_follow_start := (p_follow_up ->> 'start_time')::time;

    IF v_follow_date IS NULL OR v_follow_start IS NULL THEN
      RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|Follow-up date and time are required';
    END IF;

    IF v_follow_date <= v_now::date THEN
      RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|Follow-up must be on a later date';
    END IF;

    -- Same booking rules as create_appointment: working days/hours,
    -- validated doctor/specialty, conflict check, and price snapshot.
    v_follow_id := public._book_appointment(
      v_appointment.patient_id,
      v_appointment.doctor_id,
      v_appointment.specialty_id,
      v_follow_date,
      v_follow_start,
      p_follow_up ->> 'reason',
      'follow_up',
      COALESCE(v_appointment.parent_appointment_id, v_appointment.id)
    );

    SELECT profile_id
    INTO v_patient_profile_id
    FROM public.patients
    WHERE id = v_appointment.patient_id;

    PERFORM public._notify_profile(
      v_patient_profile_id,
      'follow_up_created',
      format(
        'A follow-up appointment was created on %s at %s',
        to_char(v_follow_date, 'YYYY-MM-DD'),
        to_char(v_follow_start, 'HH24:MI')
      ),
      v_follow_id
    );

    PERFORM public._notify_admins(
      'follow_up_created',
      'A follow-up appointment was created',
      v_follow_id
    );
  END IF;

  RETURN jsonb_build_object(
    'visit_id', v_visit_id,
    'follow_up_appointment_id', v_follow_id
  );
END;
$$;

-- ------------------------------------------------------------
-- Medicine (versioned replacement, never delete)
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.replace_medicine(
  p_medicine_id uuid,
  p_name text,
  p_dosage text,
  p_frequency text,
  p_duration text,
  p_instructions text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.actor_context;
  v_medicine public.medicine;
  v_appointment public.appointments;
  v_new_id uuid;
  v_patient_profile_id uuid;
BEGIN
  v_actor := public._require_actor(ARRAY['doctor']);

  IF COALESCE(trim(p_name), '') = ''
     OR COALESCE(trim(p_dosage), '') = ''
     OR COALESCE(trim(p_frequency), '') = ''
     OR COALESCE(trim(p_duration), '') = '' THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|Medicine details are incomplete';
  END IF;

  SELECT m.*
  INTO v_medicine
  FROM public.medicine m
  JOIN public.visits v ON v.id = m.visit_id
  JOIN public.appointments a ON a.id = v.appointment_id
  WHERE m.id = p_medicine_id
    AND a.doctor_id = v_actor.doctor_id
  FOR UPDATE OF m;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'NOT_FOUND|Medicine not found or does not belong to your patients';
  END IF;

  IF v_medicine.is_active = false THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|This medicine is already disabled';
  END IF;

  SELECT a.*
  INTO v_appointment
  FROM public.appointments a
  JOIN public.visits v ON v.appointment_id = a.id
  WHERE v.id = v_medicine.visit_id;

  SELECT profile_id
  INTO v_patient_profile_id
  FROM public.patients
  WHERE id = v_appointment.patient_id;

  UPDATE public.medicine
  SET is_active = false
  WHERE id = p_medicine_id;

  INSERT INTO public.medicine (
    visit_id,
    name,
    dosage,
    frequency,
    duration,
    instructions
  )
  VALUES (
    v_medicine.visit_id,
    trim(p_name),
    trim(p_dosage),
    trim(p_frequency),
    trim(p_duration),
    NULLIF(trim(COALESCE(p_instructions, '')), '')
  )
  RETURNING id INTO v_new_id;

  PERFORM public._notify_profile(
    v_patient_profile_id,
    'medicine_updated',
    format('Medicine updated: %s', trim(p_name)),
    v_appointment.id
  );

  RETURN v_new_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.disable_medicine(
  p_medicine_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.actor_context;
  v_medicine public.medicine;
  v_patient_profile_id uuid;
  v_appointment_id uuid;
BEGIN
  v_actor := public._require_actor(ARRAY['doctor']);

  SELECT m.*
  INTO v_medicine
  FROM public.medicine m
  JOIN public.visits v ON v.id = m.visit_id
  JOIN public.appointments a ON a.id = v.appointment_id
  WHERE m.id = p_medicine_id
    AND a.doctor_id = v_actor.doctor_id
  FOR UPDATE OF m;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'NOT_FOUND|Medicine not found or does not belong to your patients';
  END IF;

  IF v_medicine.is_active = false THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|This medicine is already disabled';
  END IF;

  SELECT p.profile_id, a.id
  INTO v_patient_profile_id, v_appointment_id
  FROM public.appointments a
  JOIN public.visits v ON v.appointment_id = a.id
  JOIN public.patients p ON p.id = a.patient_id
  WHERE v.id = v_medicine.visit_id;

  UPDATE public.medicine
  SET is_active = false
  WHERE id = p_medicine_id;

  PERFORM public._notify_profile(
    v_patient_profile_id,
    'medicine_disabled',
    format('Medicine disabled: %s', v_medicine.name),
    v_appointment_id
  );
END;
$$;

-- ------------------------------------------------------------
-- Accounts (Admin only)
-- The auth user itself is created by the server with service_role.
-- These functions create the profile rows and apply the checks.
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.create_patient_account(
  p_profile_id uuid,
  p_name text,
  p_phone text,
  p_date_of_birth date,
  p_gender text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_patient_id uuid;
BEGIN
  -- 1) Input validation
  IF COALESCE(trim(p_name), '') = '' THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|Name is required';
  END IF;

  IF p_phone IS NULL OR p_phone !~ '^\+20(10|11|12|15)[0-9]{8}$' THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|Invalid phone number';
  END IF;

  IF p_gender NOT IN ('male', 'female') THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|Invalid gender';
  END IF;

  -- 2) A session is required (signUp has already created auth.users)
  IF v_uid IS NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'AUTH_REQUIRED|You must sign in first';
  END IF;

  -- 3) Self registration: fresh account + phone must match
  IF v_uid = p_profile_id THEN
    IF EXISTS (SELECT 1 FROM public.profiles WHERE id = v_uid) THEN
      RAISE EXCEPTION USING MESSAGE = 'CONFLICT|A user profile already exists';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM auth.users u
      WHERE u.id = v_uid
        AND regexp_replace(COALESCE(u.phone, ''), '\D', '', 'g')
          = regexp_replace(p_phone, '\D', '', 'g')
    ) THEN
      RAISE EXCEPTION USING MESSAGE = 'FORBIDDEN|Phone does not match the signed-in account';
    END IF;

  -- 4) Admin creating a patient for another auth user
  ELSE
    PERFORM public._require_actor(ARRAY['admin']);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_profile_id) THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|The login account does not exist';
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = p_profile_id) THEN
    RAISE EXCEPTION USING MESSAGE = 'CONFLICT|A user profile already exists';
  END IF;

  INSERT INTO public.profiles (id, name, role, is_active)
  VALUES (p_profile_id, trim(p_name), 'patient', true);

  INSERT INTO public.patients (profile_id, phone, date_of_birth, gender)
  VALUES (p_profile_id, p_phone, p_date_of_birth, p_gender)
  RETURNING id INTO v_patient_id;

  INSERT INTO public.notification_preferences (user_id, notification_type)
  VALUES
    (p_profile_id, 'appointments'),
    (p_profile_id, 'medicine');

  PERFORM public._notify_admins(
    'patient_registered',
    format('A new patient registered: %s', trim(p_name)),
    NULL
  );

  RETURN v_patient_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_doctor_account(
  p_profile_id uuid,
  p_name text,
  p_specialty_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_doctor_id uuid;
  v_specialty public.specialties;
BEGIN
  PERFORM public._require_actor(ARRAY['admin']);

  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_profile_id) THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|The login account does not exist';
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = p_profile_id) THEN
    RAISE EXCEPTION USING MESSAGE = 'CONFLICT|A user profile already exists';
  END IF;

  IF COALESCE(trim(p_name), '') = '' THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|Name is required';
  END IF;

  SELECT *
  INTO v_specialty
  FROM public.specialties
  WHERE id = p_specialty_id;

  IF NOT FOUND OR v_specialty.is_active = false THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|This specialty is not available';
  END IF;

  IF EXISTS (SELECT 1 FROM public.doctors WHERE specialty_id = p_specialty_id) THEN
    RAISE EXCEPTION USING MESSAGE = 'CONFLICT|This specialty is already assigned to another doctor';
  END IF;

  INSERT INTO public.profiles (id, name, role, is_active)
  VALUES (p_profile_id, trim(p_name), 'doctor', true);

  INSERT INTO public.doctors (profile_id, specialty_id)
  VALUES (p_profile_id, p_specialty_id)
  RETURNING id INTO v_doctor_id;

  INSERT INTO public.notification_preferences (user_id, notification_type)
  VALUES (p_profile_id, 'appointments');

  RETURN v_doctor_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.disable_account(
  p_profile_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.actor_context;
  v_target public.profiles;
  v_clinic public.clinic;
  v_now timestamp;
BEGIN
  v_actor := public._require_actor(ARRAY['admin']);

  IF p_profile_id = v_actor.id THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|You cannot disable your own account';
  END IF;

  SELECT *
  INTO v_target
  FROM public.profiles
  WHERE id = p_profile_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'NOT_FOUND|User not found';
  END IF;

  IF v_target.role NOT IN ('patient', 'doctor') THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|Only patient and doctor accounts can be disabled';
  END IF;

  IF v_target.is_active = false THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|This account is already disabled';
  END IF;

  v_clinic := public._get_clinic();
  v_now := now() AT TIME ZONE v_clinic.timezone;

  IF v_target.role = 'patient' THEN
    IF EXISTS (
      SELECT 1
      FROM public.appointments a
      JOIN public.patients p ON p.id = a.patient_id
      WHERE p.profile_id = p_profile_id
        AND (
          (a.status = 'confirmed' AND (a.date + a.start_time) > v_now)
          OR a.status = 'in_progress'
        )
    ) THEN
      RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|This patient has upcoming appointments';
    END IF;
  ELSIF v_target.role = 'doctor' THEN
    IF EXISTS (
      SELECT 1
      FROM public.appointments a
      JOIN public.doctors d ON d.id = a.doctor_id
      WHERE d.profile_id = p_profile_id
        AND (
          (a.status = 'confirmed' AND (a.date + a.start_time) > v_now)
          OR a.status = 'in_progress'
        )
    ) THEN
      RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|This doctor has upcoming appointments';
    END IF;
  END IF;

  UPDATE public.profiles
  SET is_active = false,
      disabled_at = now(),
      disabled_by = v_actor.id
  WHERE id = p_profile_id;
END;
$$;

-- ------------------------------------------------------------
-- Permissions
-- Helpers: no client access.
-- Public RPCs: authenticated only.
-- ------------------------------------------------------------

-- Supabase grants EXECUTE on new public functions to anon and
-- authenticated explicitly, so PUBLIC alone is not enough.
REVOKE ALL ON FUNCTION public._require_actor(text[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._get_clinic() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._assert_bookable_time(date, time) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._assert_slot_available(uuid, uuid, date, time, integer, integer, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._notify_profile(uuid, text, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._notify_admins(text, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._book_appointment(uuid, uuid, uuid, date, time, text, text, uuid) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.create_appointment(uuid, date, time, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_appointment(uuid, date, time, text) TO authenticated;

REVOKE ALL ON FUNCTION public.cancel_appointment(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_appointment(uuid, text) TO authenticated;

REVOKE ALL ON FUNCTION public.start_appointment(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_appointment(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.complete_visit(uuid, text, text, jsonb, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_visit(uuid, text, text, jsonb, jsonb, jsonb) TO authenticated;

REVOKE ALL ON FUNCTION public.replace_medicine(uuid, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_medicine(uuid, text, text, text, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.disable_medicine(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.disable_medicine(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.create_patient_account(uuid, text, text, date, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_patient_account(uuid, text, text, date, text) TO authenticated;

REVOKE ALL ON FUNCTION public.create_doctor_account(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_doctor_account(uuid, text, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.disable_account(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.disable_account(uuid) TO authenticated;
