-- ------------------------------------------------------------
-- 0007: Include patient / canceller details in admin notification messages
-- ------------------------------------------------------------

-- ------------------------------------------------------------
-- 1) create_appointment
--    Same behavior as 0006; admin notification now includes
--    patient name and appointment date/time.
-- ------------------------------------------------------------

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
    format(
      'New appointment booked by %s on %s at %s',
      v_actor.name,
      to_char(p_date, 'YYYY-MM-DD'),
      to_char(p_start_time, 'HH24:MI')
    ),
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
-- 2) cancel_appointment
--    Same behavior as 0003; admin notification now includes
--    appointment date/time, canceller name and role.
-- ------------------------------------------------------------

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
      format(
        'Appointment on %s at %s was cancelled by %s (%s)',
        to_char(v_appointment.date, 'YYYY-MM-DD'),
        to_char(v_appointment.start_time, 'HH24:MI'),
        v_actor.name,
        v_actor.role
      ),
      v_appointment.id
    );
  END IF;
END;
$$;

-- ------------------------------------------------------------
-- Permissions
-- ------------------------------------------------------------

REVOKE ALL ON FUNCTION public.create_appointment(uuid, date, time, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_appointment(uuid, date, time, text) TO authenticated;

REVOKE ALL ON FUNCTION public.cancel_appointment(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_appointment(uuid, text) TO authenticated;
