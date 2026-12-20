-- ============================================================
-- Clinic Management System
-- Migration 0004: specialty management
--
-- Goal:
--   Disable a specialty only when:
--     - no active doctor account is assigned to it
--     - it has no upcoming / in-progress appointments
--   The specialty row is kept (logical disable); no physical delete.
--
-- NOT in this migration:
--   create/update specialty (handled by RLS policies in 0002)
--   doctor specialty reassignment (not supported in this stage)
-- ============================================================

CREATE OR REPLACE FUNCTION public.disable_specialty(
  p_specialty_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_specialty public.specialties;
  v_clinic public.clinic;
  v_now timestamp;
BEGIN
  PERFORM public._require_actor(ARRAY['admin']);

  SELECT *
  INTO v_specialty
  FROM public.specialties
  WHERE id = p_specialty_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'NOT_FOUND|Specialty not found';
  END IF;

  IF v_specialty.is_active = false THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|This specialty is already disabled';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.doctors d
    JOIN public.profiles p ON p.id = d.profile_id
    WHERE d.specialty_id = p_specialty_id
      AND p.is_active = true
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|This specialty has an active doctor. Disable the doctor account first';
  END IF;

  v_clinic := public._get_clinic();
  v_now := now() AT TIME ZONE v_clinic.timezone;

  IF EXISTS (
    SELECT 1
    FROM public.appointments a
    WHERE a.specialty_id = p_specialty_id
      AND (
        (a.status = 'confirmed' AND (a.date + a.start_time) > v_now)
        OR a.status = 'in_progress'
      )
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'INVALID_STATE|This specialty has upcoming appointments';
  END IF;

  UPDATE public.specialties
  SET is_active = false
  WHERE id = p_specialty_id;
END;
$$;

REVOKE ALL ON FUNCTION public.disable_specialty(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.disable_specialty(uuid) TO authenticated;
