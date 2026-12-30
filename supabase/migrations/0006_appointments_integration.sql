-- ============================================================
-- Clinic Management System
-- Migration 0006: Appointments + Patient backend contracts
--
-- Scope:
--   1. Specialty sources:
--      - get_doctor_specialty_options -> Admin doctor form
--      - get_appointment_filter_specialties -> Admin + Patient filter
--      - get_patient_booking_specialties -> Patient booking dialog
--   2. _assert_slot_available -> buffer applies to patient conflicts too
--   3. create_appointment -> returns the created appointment record
--   4. get_appointments -> scoped appointment list + filters
--   5. get_booked_times -> patient-only blocked start-time ranges
--
-- NOT in this migration:
--   frontend actions / UI / types
-- ============================================================

-- ------------------------------------------------------------
-- 1a) Doctor form specialties (Admin only)
--     Active specialties not linked to any doctor.
--     When editing, the edited doctor's own specialty is excluded too.
--     Returns: [{ id, name }]
-- ------------------------------------------------------------

DROP FUNCTION IF EXISTS public.get_available_specialties(uuid);
DROP FUNCTION IF EXISTS public.get_doctor_specialty_options(uuid);

CREATE OR REPLACE FUNCTION public.get_doctor_specialty_options(
  p_profile_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_result jsonb;
BEGIN
  PERFORM public._require_actor(ARRAY['admin']);

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', s.id,
        'name', s.name
      )
      ORDER BY s.name ASC
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM public.specialties s
  WHERE s.is_active = true
    AND NOT EXISTS (
      SELECT 1
      FROM public.doctors d
      WHERE d.specialty_id = s.id
    );

  RETURN v_result;
END;
$$;

-- ------------------------------------------------------------
-- 1b) Appointment filter specialties (Admin + Patient)
--     Admin:   all specialties [{ id, name }]
--     Patient: distinct specialties from own appointments [{ id, name }]
--     Doctor:  FORBIDDEN
-- ------------------------------------------------------------

DROP FUNCTION IF EXISTS public.get_appointment_filter_specialties();

CREATE OR REPLACE FUNCTION public.get_appointment_filter_specialties()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.actor_context;
  v_result jsonb;
BEGIN
  v_actor := public._require_actor(ARRAY['admin', 'patient']);

  IF v_actor.role = 'admin' THEN
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'name', s.name
        )
        ORDER BY s.name ASC
      ),
      '[]'::jsonb
    )
    INTO v_result
    FROM public.specialties s;
  ELSE
    IF v_actor.patient_id IS NULL THEN
      RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|No patient profile exists for this account';
    END IF;

    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'name', s.name
        )
        ORDER BY s.name ASC
      ),
      '[]'::jsonb
    )
    INTO v_result
    FROM public.specialties s
    WHERE EXISTS (
      SELECT 1
      FROM public.appointments a
      WHERE a.specialty_id = s.id
        AND a.patient_id = v_actor.patient_id
    );
  END IF;

  RETURN v_result;
END;
$$;

-- ------------------------------------------------------------
-- 1c) Patient booking specialties (Patient only)
--     Active specialties linked to an active doctor profile.
--     Returns: [{ id, name, doctorName, consultationPrice }]
-- ------------------------------------------------------------

DROP FUNCTION IF EXISTS public.get_patient_booking_specialties();

CREATE OR REPLACE FUNCTION public.get_patient_booking_specialties()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.actor_context;
  v_result jsonb;
BEGIN
  v_actor := public._require_actor(ARRAY['patient']);

  IF v_actor.patient_id IS NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|No patient profile exists for this account';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', s.id,
        'name', s.name,
        'doctorName', p.name,
        'consultationPrice', s.consultation_price
      )
      ORDER BY s.name ASC
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM public.specialties s
  JOIN public.doctors d ON d.specialty_id = s.id
  JOIN public.profiles p ON p.id = d.profile_id
  WHERE s.is_active = true
    AND p.is_active = true;

  RETURN v_result;
END;
$$;

-- ------------------------------------------------------------
-- 2) Slot availability: buffer applies to both doctor and
--    patient conflicts. Used by create_appointment and follow-up
--    booking inside complete_visit.
-- ------------------------------------------------------------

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
  -- Doctor conflict: buffer before and after the saved appointment.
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

  -- Patient conflict: same buffer rules, across all doctors.
  IF EXISTS (
    SELECT 1
    FROM public.appointments a
    WHERE a.patient_id = p_patient_id
      AND a.date = p_date
      AND a.status <> 'cancelled'
      AND (p_ignore_appointment_id IS NULL OR a.id <> p_ignore_appointment_id)
      AND v_start < (p_date + a.end_time) + v_buffer
      AND v_end + v_buffer > (p_date + a.start_time)
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'SLOT_TAKEN|You already have another appointment at this time';
  END IF;
END;
$$;

-- ------------------------------------------------------------
-- 3) create_appointment
--    Final validation (specialty/doctor active, match, conflict,
--    booking rules) remains in _book_appointment.
--    Returns the created appointment in the same shape as
--    get_appointments so the frontend can add it to state directly.
-- ------------------------------------------------------------

DROP FUNCTION IF EXISTS public.create_appointment(uuid, date, time, text);

CREATE OR REPLACE FUNCTION public.create_appointment(
  p_specialty_id uuid,
  p_date date,
  p_start_time time,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.actor_context;
  v_doctor RECORD;
  v_appointment_id uuid;
  v_appointment jsonb;
BEGIN
  v_actor := public._require_actor(ARRAY['patient']);

  IF v_actor.patient_id IS NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|No patient profile exists for this account';
  END IF;

  -- System selects the active doctor assigned to the specialty.
  SELECT d.id, d.profile_id
  INTO v_doctor
  FROM public.doctors d
  JOIN public.profiles p ON p.id = d.profile_id
  WHERE d.specialty_id = p_specialty_id
    AND p.is_active = true;

  IF v_doctor.id IS NULL THEN
    -- Preserve the previous error precedence/message for an
    -- unavailable or unknown specialty.
    IF NOT EXISTS (
      SELECT 1
      FROM public.specialties
      WHERE id = p_specialty_id
        AND is_active = true
    ) THEN
      RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|This specialty is not available';
    END IF;

    RAISE EXCEPTION USING MESSAGE = 'NOT_FOUND|No active doctor is available for this specialty';
  END IF;

  v_appointment_id := public._book_appointment(
    v_actor.patient_id,
    v_doctor.id,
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

  PERFORM public._notify_profile(
    v_doctor.profile_id,
    'appointment_created',
    format('A new appointment was booked by patient %s', v_actor.name),
    v_appointment_id
  );

  PERFORM public._notify_admins(
    'appointment_created',
    'A new appointment was created',
    v_appointment_id
  );

  SELECT jsonb_build_object(
    'id', a.id,
    'patient_id', a.patient_id,
    'doctor_id', a.doctor_id,
    'specialty_id', a.specialty_id,
    'date', a.date,
    'start_time', a.start_time,
    'end_time', a.end_time,
    'type', a.type,
    'status', a.status,
    'reason', a.reason,
    'appointment_price', a.appointment_price,
    'cancellation_reason', a.cancellation_reason,
    'cancelled_by', a.cancelled_by,
    'cancelled_at', a.cancelled_at,
    'cancelled_by_role', cp.role,
    'parent_appointment_id', a.parent_appointment_id,
    'created_at', a.created_at,
    'patient_name', pp.name,
    'doctor_name', dp.name,
    'specialty_name', s.name
  )
  INTO v_appointment
  FROM public.appointments a
  JOIN public.patients p ON p.id = a.patient_id
  JOIN public.profiles pp ON pp.id = p.profile_id
  JOIN public.doctors d ON d.id = a.doctor_id
  JOIN public.profiles dp ON dp.id = d.profile_id
  JOIN public.specialties s ON s.id = a.specialty_id
  LEFT JOIN public.profiles cp ON cp.id = a.cancelled_by
  WHERE a.id = v_appointment_id;

  RETURN v_appointment;
END;
$$;

-- ------------------------------------------------------------
-- 4) Appointment list for the current actor
--    Scope: Patient own / Doctor assigned / Admin all.
--    p_month is required (YYYY-MM).
--    p_status: confirmed | in_progress | completed | cancelled |
--              all | NULL (all/NULL = no status filter).
--    p_specialty_id applies to Patient and Admin only; ignored for
--    Doctor (already scoped to assigned appointments).
--    p_search: trimmed, case-insensitive substring match on
--              patient name and doctor name for all roles, plus
--              specialty name for Patient and Admin.
--    Names come from historical rows without is_active filtering.
-- ------------------------------------------------------------

DROP FUNCTION IF EXISTS public.get_appointments(text, text, uuid, text);

CREATE OR REPLACE FUNCTION public.get_appointments(
  p_month text,
  p_status text DEFAULT NULL,
  p_specialty_id uuid DEFAULT NULL,
  p_search text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  patient_id uuid,
  doctor_id uuid,
  specialty_id uuid,
  date date,
  start_time time,
  end_time time,
  type text,
  status text,
  reason text,
  appointment_price integer,
  cancellation_reason text,
  cancelled_by uuid,
  cancelled_at timestamptz,
  cancelled_by_role text,
  parent_appointment_id uuid,
  created_at timestamptz,
  patient_name text,
  doctor_name text,
  specialty_name text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.actor_context;
  v_start date;
  v_end date;
  v_search text;
BEGIN
  v_actor := public._require_actor();

  IF p_month IS NULL
    OR p_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|Month must use the format YYYY-MM';
  END IF;

  IF p_status IS NOT NULL
    AND p_status NOT IN (
      'confirmed',
      'in_progress',
      'completed',
      'cancelled',
      'all'
    ) THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|Invalid appointment status';
  END IF;

  v_start := to_date(p_month || '-01', 'YYYY-MM-DD');
  v_end := (v_start + interval '1 month')::date;
  v_search := NULLIF(lower(trim(p_search)), '');

  RETURN QUERY
  SELECT
    a.id,
    a.patient_id,
    a.doctor_id,
    a.specialty_id,
    a.date,
    a.start_time,
    a.end_time,
    a.type,
    a.status,
    a.reason,
    a.appointment_price,
    a.cancellation_reason,
    a.cancelled_by,
    a.cancelled_at,
    cp.role AS cancelled_by_role,
    a.parent_appointment_id,
    a.created_at,
    pp.name AS patient_name,
    dp.name AS doctor_name,
    s.name AS specialty_name
  FROM public.appointments a
  JOIN public.patients p ON p.id = a.patient_id
  JOIN public.profiles pp ON pp.id = p.profile_id
  JOIN public.doctors d ON d.id = a.doctor_id
  JOIN public.profiles dp ON dp.id = d.profile_id
  JOIN public.specialties s ON s.id = a.specialty_id
  LEFT JOIN public.profiles cp ON cp.id = a.cancelled_by
  WHERE a.date >= v_start
    AND a.date < v_end
    AND (
      v_actor.role = 'admin'
      OR (v_actor.role = 'patient' AND a.patient_id = v_actor.patient_id)
      OR (v_actor.role = 'doctor' AND a.doctor_id = v_actor.doctor_id)
    )
    AND (
      p_status IS NULL
      OR p_status = 'all'
      OR a.status = p_status
    )
    AND (
      v_actor.role = 'doctor'
      OR p_specialty_id IS NULL
      OR a.specialty_id = p_specialty_id
    )
    AND (
      v_search IS NULL
      OR position(v_search in lower(pp.name)) > 0
      OR position(v_search in lower(dp.name)) > 0
      OR (
        v_actor.role <> 'doctor'
        AND position(v_search in lower(s.name)) > 0
      )
    )
  ORDER BY a.date ASC, a.start_time ASC;
END;
$$;

-- ------------------------------------------------------------
-- 5) Blocked start-time ranges for Patient booking
--    Each range is (start - duration - buffer, end + buffer) using
--    the current clinic duration/buffer. It includes the selected
--    doctor's non-cancelled appointments and the caller's own
--    non-cancelled appointments on the same date.
--    Returns no patient/doctor data.
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_booked_times(
  p_specialty_id uuid,
  p_date date
)
RETURNS TABLE (start_time time, end_time time)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.actor_context;
  v_clinic public.clinic;
  v_doctor_id uuid;
  v_lead_minutes integer;
BEGIN
  v_actor := public._require_actor(ARRAY['patient']);

  IF v_actor.patient_id IS NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|No patient profile exists for this account';
  END IF;

  IF p_specialty_id IS NULL OR p_date IS NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|Specialty and date are required';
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

  v_clinic := public._get_clinic();
  v_lead_minutes := v_clinic.duration + v_clinic.buffer_time;

  RETURN QUERY
  WITH busy AS (
    SELECT a.start_time AS appointment_start, a.end_time AS appointment_end
    FROM public.appointments a
    WHERE a.date = p_date
      AND a.status <> 'cancelled'
      AND (
        a.doctor_id = v_doctor_id
        OR a.patient_id = v_actor.patient_id
      )
  )
  SELECT DISTINCT
    (
      time '00:00' + make_interval(
        secs => GREATEST(
          0::double precision,
          EXTRACT(EPOCH FROM b.appointment_start)::double precision
            - (v_lead_minutes * 60)::double precision
        )
      )
    )::time,
    (
      time '00:00' + make_interval(
        secs => LEAST(
          86399::double precision,
          EXTRACT(EPOCH FROM b.appointment_end)::double precision
            + (v_clinic.buffer_time * 60)::double precision
        )
      )
    )::time
  FROM busy b
  ORDER BY 1, 2;
END;
$$;

-- ------------------------------------------------------------
-- Permissions
-- ------------------------------------------------------------

REVOKE ALL ON FUNCTION public.get_doctor_specialty_options(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_doctor_specialty_options(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.get_appointment_filter_specialties() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_appointment_filter_specialties() TO authenticated;

REVOKE ALL ON FUNCTION public.get_patient_booking_specialties() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_patient_booking_specialties() TO authenticated;

REVOKE ALL ON FUNCTION public.create_appointment(uuid, date, time, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_appointment(uuid, date, time, text) TO authenticated;

REVOKE ALL ON FUNCTION public.get_appointments(text, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_appointments(text, text, uuid, text) TO authenticated;

REVOKE ALL ON FUNCTION public.get_booked_times(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_booked_times(uuid, date) TO authenticated;
