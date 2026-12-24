-- ============================================================
-- Clinic Management System
-- Migration 0005: account updates (admin only)
--
-- Goal:
--   Update a Doctor or Patient account from the admin panel.
--   Only active accounts can be edited.
--   Doctor:
--     - name + specialty
--     - specialty must be active and not assigned to another doctor
--     - changing specialty is blocked when the doctor has upcoming
--       / in-progress appointments
--   Patient:
--     - name + phone + date of birth + gender
--
-- Email (doctor) and phone (patient) live in auth.users and are
-- updated by the server with service_role. The RPCs below update
-- the public tables only and return the saved account payload;
-- the server compensates on failure.
--
-- Also exposes the available specialties for the Doctor form:
--   active specialties that are not assigned to another doctor.
--
-- NOT in this migration:
--   create / disable accounts (0003)
--   RLS (0002)
-- ============================================================

-- ------------------------------------------------------------
-- Internal: build the saved account payload (UserRecord shape)
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public._account_record(
  p_profile_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_profile public.profiles;
  v_doctor public.doctors;
  v_patient public.patients;
  v_specialty_name text;
BEGIN
  SELECT *
  INTO v_profile
  FROM public.profiles
  WHERE id = p_profile_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'NOT_FOUND|User not found';
  END IF;

  IF v_profile.role = 'doctor' THEN
    SELECT *
    INTO v_doctor
    FROM public.doctors
    WHERE profile_id = p_profile_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION USING MESSAGE = 'NOT_FOUND|Doctor record not found';
    END IF;

    SELECT name
    INTO v_specialty_name
    FROM public.specialties
    WHERE id = v_doctor.specialty_id;

    RETURN jsonb_build_object(
      'id', v_profile.id,
      'role', 'doctor',
      'name', v_profile.name,
      'isActive', v_profile.is_active,
      'createdAt', v_profile.created_at,
      'doctorId', v_doctor.id,
      'specialtyId', v_doctor.specialty_id,
      'specialtyName', COALESCE(v_specialty_name, '')
    );
  ELSIF v_profile.role = 'patient' THEN
    SELECT *
    INTO v_patient
    FROM public.patients
    WHERE profile_id = p_profile_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION USING MESSAGE = 'NOT_FOUND|Patient record not found';
    END IF;

    RETURN jsonb_build_object(
      'id', v_profile.id,
      'role', 'patient',
      'name', v_profile.name,
      'isActive', v_profile.is_active,
      'createdAt', v_profile.created_at,
      'patientId', v_patient.id,
      'phone', v_patient.phone,
      'dateOfBirth', to_char(v_patient.date_of_birth, 'YYYY-MM-DD'),
      'gender', v_patient.gender
    );
  END IF;

  RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|Only patient and doctor accounts are supported';
END;
$$;

-- ------------------------------------------------------------
-- Admin read: saved account payload for create operations
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_account_record(
  p_profile_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM public._require_actor(ARRAY['admin']);
  RETURN public._account_record(p_profile_id);
END;
$$;

-- ------------------------------------------------------------
-- Admin read: available specialties for the Doctor form
-- When p_profile_id is sent, the doctor's own specialty stays
-- selectable while editing.
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_available_specialties(
  p_profile_id uuid DEFAULT NULL
)
RETURNS TABLE (id uuid, name text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM public._require_actor(ARRAY['admin']);

  RETURN QUERY
  SELECT s.id, s.name
  FROM public.specialties s
  WHERE s.is_active = true
    AND NOT EXISTS (
      SELECT 1
      FROM public.doctors d
      WHERE d.specialty_id = s.id
        AND (p_profile_id IS NULL OR d.profile_id <> p_profile_id)
    )
  ORDER BY s.name ASC;
END;
$$;

-- ------------------------------------------------------------
-- Update Doctor (admin only)
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.update_doctor_account(
  p_profile_id uuid,
  p_name text,
  p_specialty_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_target public.profiles;
  v_doctor public.doctors;
  v_specialty public.specialties;
  v_clinic public.clinic;
  v_now timestamp;
BEGIN
  PERFORM public._require_actor(ARRAY['admin']);

  IF COALESCE(trim(p_name), '') = '' THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|Name is required';
  END IF;

  SELECT *
  INTO v_target
  FROM public.profiles
  WHERE id = p_profile_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'NOT_FOUND|User not found';
  END IF;

  IF v_target.role <> 'doctor' THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|This account is not a doctor';
  END IF;

  IF v_target.is_active = false THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|This account is disabled';
  END IF;

  SELECT *
  INTO v_doctor
  FROM public.doctors
  WHERE profile_id = p_profile_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'NOT_FOUND|Doctor record not found';
  END IF;

  IF v_doctor.specialty_id <> p_specialty_id THEN
    SELECT *
    INTO v_specialty
    FROM public.specialties
    WHERE id = p_specialty_id;

    IF NOT FOUND OR v_specialty.is_active = false THEN
      RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|This specialty is not available';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.doctors d
      WHERE d.specialty_id = p_specialty_id
        AND d.profile_id <> p_profile_id
    ) THEN
      RAISE EXCEPTION USING MESSAGE = 'CONFLICT|This specialty is already assigned to another doctor';
    END IF;

    v_clinic := public._get_clinic();
    v_now := now() AT TIME ZONE v_clinic.timezone;

    IF EXISTS (
      SELECT 1
      FROM public.appointments a
      WHERE a.doctor_id = v_doctor.id
        AND (
          (a.status = 'confirmed' AND (a.date + a.start_time) > v_now)
          OR a.status = 'in_progress'
        )
    ) THEN
      RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|This doctor has upcoming appointments';
    END IF;

    UPDATE public.doctors
    SET specialty_id = p_specialty_id
    WHERE id = v_doctor.id;
  END IF;

  UPDATE public.profiles
  SET name = trim(p_name)
  WHERE id = p_profile_id;

  RETURN public._account_record(p_profile_id);
END;
$$;

-- ------------------------------------------------------------
-- Update Patient (admin only)
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.update_patient_account(
  p_profile_id uuid,
  p_name text,
  p_phone text,
  p_date_of_birth date,
  p_gender text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_target public.profiles;
  v_patient public.patients;
BEGIN
  PERFORM public._require_actor(ARRAY['admin']);

  IF COALESCE(trim(p_name), '') = '' THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|Name is required';
  END IF;

  IF p_phone IS NULL OR p_phone !~ '^\+20(10|11|12|15)[0-9]{8}$' THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|Invalid phone number';
  END IF;

  IF p_date_of_birth IS NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|Date of birth is required';
  END IF;

  IF p_gender IS NULL OR p_gender NOT IN ('male', 'female') THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|Invalid gender';
  END IF;

  SELECT *
  INTO v_target
  FROM public.profiles
  WHERE id = p_profile_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'NOT_FOUND|User not found';
  END IF;

  IF v_target.role <> 'patient' THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_INPUT|This account is not a patient';
  END IF;

  IF v_target.is_active = false THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|This account is disabled';
  END IF;

  SELECT *
  INTO v_patient
  FROM public.patients
  WHERE profile_id = p_profile_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'NOT_FOUND|Patient record not found';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.patients p
    WHERE p.phone = p_phone
      AND p.profile_id <> p_profile_id
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'CONFLICT|This phone number is already in use';
  END IF;

  UPDATE public.profiles
  SET name = trim(p_name)
  WHERE id = p_profile_id;

  UPDATE public.patients
  SET phone = p_phone,
      date_of_birth = p_date_of_birth,
      gender = p_gender
  WHERE id = v_patient.id;

  RETURN public._account_record(p_profile_id);
END;
$$;

-- ------------------------------------------------------------
-- Permissions
-- ------------------------------------------------------------

REVOKE ALL ON FUNCTION public._account_record(uuid) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.get_account_record(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_account_record(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.get_available_specialties(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_available_specialties(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.update_doctor_account(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_doctor_account(uuid, text, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.update_patient_account(uuid, text, text, date, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_patient_account(uuid, text, text, date, text) TO authenticated;
