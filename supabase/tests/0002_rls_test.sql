-- ============================================================
-- RLS test for migration 0002
--
-- How to read the result:
--   The last result set has: check_name | actual | expected | status
--   status = PASS or FAIL
--
-- This script runs inside one transaction and ends with ROLLBACK.
-- No test data is saved.
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- Result table + small helpers
-- Helpers are SECURITY INVOKER, so the dynamic SQL runs with the
-- current role and RLS applies normally.
-- ------------------------------------------------------------

CREATE TABLE public._rls_test_results (
  check_name text PRIMARY KEY,
  actual integer NOT NULL,
  expected integer NOT NULL,
  status text NOT NULL CHECK (status IN ('PASS', 'FAIL')),
  details text NULL
);

GRANT SELECT, INSERT ON public._rls_test_results TO authenticated, anon;

CREATE OR REPLACE FUNCTION public._rls_check_count(
  p_name text,
  p_sql text,
  p_expected integer
)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_actual integer;
BEGIN
  EXECUTE p_sql INTO v_actual;

  INSERT INTO public._rls_test_results (check_name, actual, expected, status)
  VALUES (
    p_name,
    v_actual,
    p_expected,
    CASE WHEN v_actual = p_expected THEN 'PASS' ELSE 'FAIL' END
  );
END;
$$;

CREATE OR REPLACE FUNCTION public._rls_check_rowcount(
  p_name text,
  p_sql text,
  p_expected integer
)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_actual integer;
BEGIN
  EXECUTE p_sql;
  GET DIAGNOSTICS v_actual = ROW_COUNT;

  INSERT INTO public._rls_test_results (check_name, actual, expected, status)
  VALUES (
    p_name,
    v_actual,
    p_expected,
    CASE WHEN v_actual = p_expected THEN 'PASS' ELSE 'FAIL' END
  );
END;
$$;

CREATE OR REPLACE FUNCTION public._rls_expect_error(
  p_name text,
  p_sql text
)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;

    INSERT INTO public._rls_test_results (check_name, actual, expected, status)
    VALUES (p_name, 1, 0, 'FAIL');
  EXCEPTION
    WHEN insufficient_privilege THEN
      INSERT INTO public._rls_test_results (check_name, actual, expected, status)
      VALUES (p_name, 0, 0, 'PASS');
  END;
END;
$$;

GRANT EXECUTE ON FUNCTION public._rls_check_count(text, text, integer) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public._rls_check_rowcount(text, text, integer) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public._rls_expect_error(text, text) TO authenticated, anon;

-- ------------------------------------------------------------
-- Test data
-- ------------------------------------------------------------

INSERT INTO auth.users (id) VALUES
  ('11111111-1111-1111-1111-111111111111'), -- patient A
  ('22222222-2222-2222-2222-222222222222'), -- patient B
  ('33333333-3333-3333-3333-333333333333'), -- patient C
  ('44444444-4444-4444-4444-444444444444'), -- patient D (inactive)
  ('55555555-5555-5555-5555-555555555555'), -- doctor A
  ('66666666-6666-6666-6666-666666666666'), -- doctor B
  ('77777777-7777-7777-7777-777777777777')  -- admin
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, name, role, is_active) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Patient A', 'patient', true),
  ('22222222-2222-2222-2222-222222222222', 'Patient B', 'patient', true),
  ('33333333-3333-3333-3333-333333333333', 'Patient C', 'patient', true),
  ('44444444-4444-4444-4444-444444444444', 'Patient D Inactive', 'patient', false),
  ('55555555-5555-5555-5555-555555555555', 'Doctor A', 'doctor', true),
  ('66666666-6666-6666-6666-666666666666', 'Doctor B', 'doctor', true),
  ('77777777-7777-7777-7777-777777777777', 'Admin', 'admin', true);

INSERT INTO public.patients (id, profile_id, phone, date_of_birth, gender) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', '+201012345678', '1990-01-01', 'male'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', '+201112345678', '1991-01-01', 'female'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', '33333333-3333-3333-3333-333333333333', '+201212345678', '1992-01-01', 'male'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', '44444444-4444-4444-4444-444444444444', '+201512345678', '1993-01-01', 'female');

INSERT INTO public.specialties (id, name, consultation_price, follow_up_price, is_active) VALUES
  ('99999999-9999-9999-9999-999999999991', 'Cardiology', 100, 50, true),
  ('99999999-9999-9999-9999-999999999992', 'Dermatology', 100, 50, true),
  ('99999999-9999-9999-9999-999999999993', 'Inactive Specialty', 100, 50, false);

INSERT INTO public.doctors (id, profile_id, specialty_id) VALUES
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', '55555555-5555-5555-5555-555555555555', '99999999-9999-9999-9999-999999999991'),
  ('ffffffff-ffff-ffff-ffff-ffffffffffff', '66666666-6666-6666-6666-666666666666', '99999999-9999-9999-9999-999999999992');

INSERT INTO public.clinic
  (id, name, description, phone, address, working_days, opening_time, closing_time, duration, buffer_time)
VALUES
  ('12121212-1212-1212-1212-121212121212', 'Test Clinic', 'Test description', '01000000000', 'Test address',
   ARRAY['sunday', 'monday'], '09:00', '17:00', 30, 10);

INSERT INTO public.appointments
  (id, patient_id, doctor_id, specialty_id, date, start_time, end_time, type, status, appointment_price)
VALUES
  ('10101010-1010-1010-1010-101010101010',
   'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
   '99999999-9999-9999-9999-999999999991',
   current_date, '10:00', '10:30', 'regular', 'completed', 100),

  ('20202020-2020-2020-2020-202020202020',
   'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
   '99999999-9999-9999-9999-999999999991',
   current_date, '11:00', '11:30', 'regular', 'confirmed', 100),

  ('30303030-3030-3030-3030-303030303030',
   'cccccccc-cccc-cccc-cccc-cccccccccccc',
   'ffffffff-ffff-ffff-ffff-ffffffffffff',
   '99999999-9999-9999-9999-999999999992',
   current_date, '10:00', '10:30', 'regular', 'completed', 100);

INSERT INTO public.visits (id, appointment_id, diagnosis) VALUES
  ('40404040-4040-4040-4040-404040404040', '10101010-1010-1010-1010-101010101010', 'Flu'),
  ('50505050-5050-5050-5050-505050505050', '30303030-3030-3030-3030-303030303030', 'Cold');

INSERT INTO public.vitals (id, visit_id, temperature) VALUES
  ('60606060-6060-6060-6060-606060606060', '40404040-4040-4040-4040-404040404040', 37.5),
  ('61616161-6161-6161-6161-616161616161', '50505050-5050-5050-5050-505050505050', 36.8);

INSERT INTO public.medicine (id, visit_id, name, dosage, frequency, duration, is_active) VALUES
  ('70707070-7070-7070-7070-707070707070', '40404040-4040-4040-4040-404040404040', 'Paracetamol', '500mg', 'twice daily', '5 days', true),
  ('71717171-7171-7171-7171-717171717171', '40404040-4040-4040-4040-404040404040', 'Old Medicine', '1 tab', 'daily', '3 days', false),
  ('72727272-7272-7272-7272-727272727272', '50505050-5050-5050-5050-505050505050', 'Ibuprofen', '200mg', 'daily', '2 days', true);

INSERT INTO public.notifications (id, profile_id, type, message, appointment_id) VALUES
  ('80808080-8080-8080-8080-808080808080', '11111111-1111-1111-1111-111111111111', 'appointment_created', 'Patient A notification', '10101010-1010-1010-1010-101010101010'),
  ('81818181-8181-8181-8181-818181818181', '22222222-2222-2222-2222-222222222222', 'appointment_created', 'Patient B notification', '20202020-2020-2020-2020-202020202020'),
  ('82828282-8282-8282-8282-828282828282', '55555555-5555-5555-5555-555555555555', 'appointment_created', 'Doctor A notification', '10101010-1010-1010-1010-101010101010'),
  ('83838383-8383-8383-8383-838383838383', '77777777-7777-7777-7777-777777777777', 'appointment_created', 'Admin appointment notification', '10101010-1010-1010-1010-101010101010'),
  ('84848484-8484-8484-8484-848484848484', '77777777-7777-7777-7777-777777777777', 'patient_registered', 'Admin registration notification', NULL);

INSERT INTO public.notification_preferences (id, user_id, notification_type, enabled) VALUES
  ('90909090-9090-9090-9090-909090909090', '11111111-1111-1111-1111-111111111111', 'appointments', false);

-- ------------------------------------------------------------
-- Policy metadata checks (run as postgres)
-- ------------------------------------------------------------

SELECT public._rls_check_count(
  'public_policy_count',
  $q$SELECT count(*) FROM pg_policies WHERE schemaname = 'public'$q$,
  31
);

SELECT public._rls_check_count(
  'rls_enabled_table_count',
  $q$SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity$q$,
  11
);

SELECT public._rls_check_count(
  'old_policy_names_removed',
  $q$SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND policyname IN (
    'profiles_select_doctors',
    'profiles_select_patients_for_doctor',
    'profiles_select_admin',
    'patients_select_doctor',
    'patients_select_admin',
    'doctors_select_authenticated',
    'specialties_select_anon',
    'specialties_select_authenticated',
    'appointments_select_patient',
    'appointments_select_doctor',
    'appointments_select_admin',
    'visits_select_patient',
    'visits_select_doctor',
    'vitals_select_patient',
    'vitals_select_doctor',
    'medicine_select_patient',
    'medicine_select_doctor',
    'clinic_insert_admin',
    'notification_preferences_insert_own',
    'notification_preferences_delete_own'
  )$q$,
  0
);

SELECT public._rls_check_count(
  'new_policy_names_present',
  $q$SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND policyname IN (
    'users_read_doctor_profiles',
    'doctor_reads_assigned_patient_profiles',
    'admin_reads_all_profiles',
    'doctor_reads_assigned_patients',
    'admin_reads_all_patients',
    'active_users_read_doctors',
    'anon_reads_active_specialties',
    'authenticated_users_read_specialties',
    'patient_reads_own_appointments',
    'doctor_reads_assigned_appointments',
    'admin_reads_all_appointments',
    'patient_reads_own_visits',
    'doctor_reads_assigned_visits',
    'patient_reads_own_vitals',
    'doctor_reads_assigned_vitals',
    'patient_reads_own_active_medicine',
    'doctor_reads_assigned_medicine',
    'admin_reads_all_visits',
    'admin_reads_all_vitals',
    'admin_reads_all_medicine'
  )$q$,
  20
);

SELECT public._rls_check_count(
  'preference_write_policies_removed',
  $q$SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'notification_preferences' AND cmd IN ('INSERT', 'DELETE')$q$,
  0
);

-- ------------------------------------------------------------
-- Patient A
-- ------------------------------------------------------------

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rls_check_count('patient_profiles', $q$SELECT count(*) FROM public.profiles$q$, 3);
SELECT public._rls_check_count('patient_own_patient_row', $q$SELECT count(*) FROM public.patients$q$, 1);
SELECT public._rls_check_count('patient_doctors', $q$SELECT count(*) FROM public.doctors$q$, 2);
SELECT public._rls_check_count('patient_specialties', $q$SELECT count(*) FROM public.specialties$q$, 3);
SELECT public._rls_check_count('patient_own_appointments', $q$SELECT count(*) FROM public.appointments$q$, 1);
SELECT public._rls_check_count('patient_own_visits', $q$SELECT count(*) FROM public.visits$q$, 1);
SELECT public._rls_check_count('patient_own_vitals', $q$SELECT count(*) FROM public.vitals$q$, 1);
SELECT public._rls_check_count('patient_active_medicine_only', $q$SELECT count(*) FROM public.medicine$q$, 1);
SELECT public._rls_check_count('patient_own_notifications', $q$SELECT count(*) FROM public.notifications$q$, 1);
SELECT public._rls_check_count('patient_own_preferences', $q$SELECT count(*) FROM public.notification_preferences$q$, 1);
SELECT public._rls_check_count('patient_reads_clinic', $q$SELECT count(*) FROM public.clinic$q$, 1);

SELECT public._rls_check_rowcount(
  'patient_updates_own_name',
  $q$UPDATE public.profiles SET name = 'Patient A Updated' WHERE id = '11111111-1111-1111-1111-111111111111'$q$,
  1
);

SELECT public._rls_check_rowcount(
  'patient_updates_other_profile',
  $q$UPDATE public.profiles SET name = 'Hacked' WHERE id = '22222222-2222-2222-2222-222222222222'$q$,
  0
);

SELECT public._rls_expect_error(
  'patient_cannot_change_role',
  $q$UPDATE public.profiles SET role = 'admin' WHERE id = '11111111-1111-1111-1111-111111111111'$q$
);

SELECT public._rls_check_rowcount(
  'patient_marks_notification_read',
  $q$UPDATE public.notifications SET is_read = true WHERE id = '80808080-8080-8080-8080-808080808080'$q$,
  1
);

SELECT public._rls_expect_error(
  'patient_cannot_edit_notification_message',
  $q$UPDATE public.notifications SET message = 'changed' WHERE id = '80808080-8080-8080-8080-808080808080'$q$
);

SELECT public._rls_check_rowcount(
  'patient_updates_preference',
  $q$UPDATE public.notification_preferences SET enabled = true WHERE id = '90909090-9090-9090-9090-909090909090'$q$,
  1
);

SELECT public._rls_check_rowcount(
  'patient_cannot_delete_preference',
  $q$DELETE FROM public.notification_preferences WHERE id = '90909090-9090-9090-9090-909090909090'$q$,
  0
);

SELECT public._rls_expect_error(
  'patient_cannot_insert_preference',
  $q$INSERT INTO public.notification_preferences (user_id, notification_type, enabled) VALUES ('11111111-1111-1111-1111-111111111111', 'medicine', false)$q$
);

SELECT public._rls_expect_error(
  'patient_cannot_insert_appointment',
  $q$INSERT INTO public.appointments (patient_id, doctor_id, specialty_id, date, start_time, end_time, type, status, appointment_price) VALUES ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', '99999999-9999-9999-9999-999999999991', current_date + 1, '09:00', '09:30', 'regular', 'confirmed', 100)$q$
);

SELECT public._rls_check_rowcount(
  'patient_cannot_cancel_directly',
  $q$UPDATE public.appointments SET status = 'cancelled', cancellation_reason = 'PATIENT_CANNOT_ATTEND', cancelled_by = '11111111-1111-1111-1111-111111111111', cancelled_at = now() WHERE id = '10101010-1010-1010-1010-101010101010'$q$,
  0
);

SELECT public._rls_expect_error(
  'patient_cannot_insert_visit',
  $q$INSERT INTO public.visits (appointment_id, diagnosis) VALUES ('20202020-2020-2020-2020-202020202020', 'Test')$q$
);

SELECT public._rls_expect_error(
  'patient_cannot_insert_vitals',
  $q$INSERT INTO public.vitals (visit_id, temperature) VALUES ('40404040-4040-4040-4040-404040404040', 37.0)$q$
);

SELECT public._rls_expect_error(
  'patient_cannot_insert_medicine',
  $q$INSERT INTO public.medicine (visit_id, name, dosage, frequency, duration) VALUES ('40404040-4040-4040-4040-404040404040', 'Test', '1 tab', 'daily', '1 day')$q$
);

SELECT public._rls_expect_error(
  'patient_cannot_insert_notification',
  $q$INSERT INTO public.notifications (profile_id, type, message) VALUES ('11111111-1111-1111-1111-111111111111', 'appointment_created', 'Test')$q$
);

-- ------------------------------------------------------------
-- Doctor A (assigned patients: Patient A + Patient B)
-- ------------------------------------------------------------

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"55555555-5555-5555-5555-555555555555"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rls_check_count('doctor_profiles', $q$SELECT count(*) FROM public.profiles$q$, 4);
SELECT public._rls_check_count('doctor_assigned_patients', $q$SELECT count(*) FROM public.patients$q$, 2);
SELECT public._rls_check_count('doctor_doctors', $q$SELECT count(*) FROM public.doctors$q$, 2);
SELECT public._rls_check_count('doctor_specialties', $q$SELECT count(*) FROM public.specialties$q$, 3);
SELECT public._rls_check_count('doctor_assigned_appointments', $q$SELECT count(*) FROM public.appointments$q$, 2);
SELECT public._rls_check_count('doctor_assigned_visits', $q$SELECT count(*) FROM public.visits$q$, 1);
SELECT public._rls_check_count('doctor_assigned_vitals', $q$SELECT count(*) FROM public.vitals$q$, 1);
SELECT public._rls_check_count('doctor_assigned_medicine_includes_inactive', $q$SELECT count(*) FROM public.medicine$q$, 2);
SELECT public._rls_check_count('doctor_own_notifications', $q$SELECT count(*) FROM public.notifications$q$, 1);
SELECT public._rls_check_count('doctor_reads_clinic', $q$SELECT count(*) FROM public.clinic$q$, 1);

SELECT public._rls_expect_error(
  'doctor_cannot_insert_medicine',
  $q$INSERT INTO public.medicine (visit_id, name, dosage, frequency, duration) VALUES ('40404040-4040-4040-4040-404040404040', 'Test', '1 tab', 'daily', '1 day')$q$
);

SELECT public._rls_check_rowcount(
  'doctor_cannot_delete_medicine',
  $q$DELETE FROM public.medicine WHERE id = '70707070-7070-7070-7070-707070707070'$q$,
  0
);

SELECT public._rls_check_rowcount(
  'doctor_cannot_start_appointment_directly',
  $q$UPDATE public.appointments SET status = 'in_progress' WHERE id = '10101010-1010-1010-1010-101010101010'$q$,
  0
);

SELECT public._rls_expect_error(
  'doctor_cannot_insert_visit',
  $q$INSERT INTO public.visits (appointment_id, diagnosis) VALUES ('20202020-2020-2020-2020-202020202020', 'Test')$q$
);

SELECT public._rls_expect_error(
  'doctor_cannot_insert_vitals',
  $q$INSERT INTO public.vitals (visit_id, temperature) VALUES ('40404040-4040-4040-4040-404040404040', 37.0)$q$
);

-- ------------------------------------------------------------
-- Doctor B (must not see Doctor A data)
-- ------------------------------------------------------------

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"66666666-6666-6666-6666-666666666666"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rls_check_count('doctor_b_profiles', $q$SELECT count(*) FROM public.profiles$q$, 3);
SELECT public._rls_check_count('doctor_b_patients', $q$SELECT count(*) FROM public.patients$q$, 1);
SELECT public._rls_check_count('doctor_b_appointments', $q$SELECT count(*) FROM public.appointments$q$, 1);
SELECT public._rls_check_count('doctor_b_visits', $q$SELECT count(*) FROM public.visits$q$, 1);
SELECT public._rls_check_count('doctor_b_vitals', $q$SELECT count(*) FROM public.vitals$q$, 1);
SELECT public._rls_check_count('doctor_b_medicine', $q$SELECT count(*) FROM public.medicine$q$, 1);
SELECT public._rls_check_count('doctor_b_notifications', $q$SELECT count(*) FROM public.notifications$q$, 0);

-- ------------------------------------------------------------
-- Admin (read-only medical access)
-- ------------------------------------------------------------

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"77777777-7777-7777-7777-777777777777"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rls_check_count('admin_all_profiles', $q$SELECT count(*) FROM public.profiles$q$, 7);
SELECT public._rls_check_count('admin_all_patients', $q$SELECT count(*) FROM public.patients$q$, 4);
SELECT public._rls_check_count('admin_all_doctors', $q$SELECT count(*) FROM public.doctors$q$, 2);
SELECT public._rls_check_count('admin_all_specialties', $q$SELECT count(*) FROM public.specialties$q$, 3);
SELECT public._rls_check_count('admin_all_appointments', $q$SELECT count(*) FROM public.appointments$q$, 3);
SELECT public._rls_check_count('admin_all_visits', $q$SELECT count(*) FROM public.visits$q$, 2);
SELECT public._rls_check_count('admin_all_vitals', $q$SELECT count(*) FROM public.vitals$q$, 2);
SELECT public._rls_check_count('admin_all_medicine_includes_inactive', $q$SELECT count(*) FROM public.medicine$q$, 3);
SELECT public._rls_check_count('admin_own_notifications_only', $q$SELECT count(*) FROM public.notifications$q$, 2);
SELECT public._rls_check_count('admin_reads_clinic', $q$SELECT count(*) FROM public.clinic$q$, 1);

SELECT public._rls_check_rowcount(
  'admin_updates_specialty',
  $q$UPDATE public.specialties SET consultation_price = 120 WHERE id = '99999999-9999-9999-9999-999999999991'$q$,
  1
);

SELECT public._rls_check_rowcount(
  'admin_cannot_update_appointment_directly',
  $q$UPDATE public.appointments SET status = 'in_progress' WHERE id = '10101010-1010-1010-1010-101010101010'$q$,
  0
);

SELECT public._rls_check_rowcount(
  'admin_cannot_update_visit_directly',
  $q$UPDATE public.visits SET diagnosis = 'Hacked' WHERE id = '40404040-4040-4040-4040-404040404040'$q$,
  0
);

SELECT public._rls_expect_error(
  'admin_cannot_insert_medicine',
  $q$INSERT INTO public.medicine (visit_id, name, dosage, frequency, duration) VALUES ('40404040-4040-4040-4040-404040404040', 'Test', '1 tab', 'daily', '1 day')$q$
);

-- ------------------------------------------------------------
-- Inactive Patient D
-- ------------------------------------------------------------

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rls_check_count('inactive_own_profile', $q$SELECT count(*) FROM public.profiles$q$, 1);
SELECT public._rls_check_count('inactive_no_patient_row', $q$SELECT count(*) FROM public.patients$q$, 0);
SELECT public._rls_check_count('inactive_no_doctors', $q$SELECT count(*) FROM public.doctors$q$, 0);
SELECT public._rls_check_count('inactive_no_specialties', $q$SELECT count(*) FROM public.specialties$q$, 0);
SELECT public._rls_check_count('inactive_no_appointments', $q$SELECT count(*) FROM public.appointments$q$, 0);
SELECT public._rls_check_count('inactive_no_visits', $q$SELECT count(*) FROM public.visits$q$, 0);
SELECT public._rls_check_count('inactive_no_vitals', $q$SELECT count(*) FROM public.vitals$q$, 0);
SELECT public._rls_check_count('inactive_no_medicine', $q$SELECT count(*) FROM public.medicine$q$, 0);
SELECT public._rls_check_count('inactive_no_notifications', $q$SELECT count(*) FROM public.notifications$q$, 0);
SELECT public._rls_check_count('inactive_no_preferences', $q$SELECT count(*) FROM public.notification_preferences$q$, 0);
SELECT public._rls_check_count('inactive_reads_public_clinic', $q$SELECT count(*) FROM public.clinic$q$, 1);

-- ------------------------------------------------------------
-- Anonymous
-- ------------------------------------------------------------

RESET ROLE;
SELECT set_config('request.jwt.claims', '{}', true);
SET LOCAL ROLE anon;

SELECT public._rls_check_count('anon_reads_public_clinic', $q$SELECT count(*) FROM public.clinic$q$, 1);
SELECT public._rls_check_count('anon_reads_active_specialties_only', $q$SELECT count(*) FROM public.specialties$q$, 2);
SELECT public._rls_check_count('anon_no_profiles', $q$SELECT count(*) FROM public.profiles$q$, 0);
SELECT public._rls_check_count('anon_no_doctors', $q$SELECT count(*) FROM public.doctors$q$, 0);
SELECT public._rls_check_count('anon_no_patients', $q$SELECT count(*) FROM public.patients$q$, 0);
SELECT public._rls_check_count('anon_no_appointments', $q$SELECT count(*) FROM public.appointments$q$, 0);
SELECT public._rls_check_count('anon_no_visits', $q$SELECT count(*) FROM public.visits$q$, 0);
SELECT public._rls_check_count('anon_no_vitals', $q$SELECT count(*) FROM public.vitals$q$, 0);
SELECT public._rls_check_count('anon_no_medicine', $q$SELECT count(*) FROM public.medicine$q$, 0);
SELECT public._rls_check_count('anon_no_notifications', $q$SELECT count(*) FROM public.notifications$q$, 0);
SELECT public._rls_check_count('anon_no_preferences', $q$SELECT count(*) FROM public.notification_preferences$q$, 0);

-- ------------------------------------------------------------
-- Result
-- ------------------------------------------------------------

RESET ROLE;

SELECT
  count(*) FILTER (WHERE status = 'PASS') AS passed,
  count(*) FILTER (WHERE status = 'FAIL') AS failed,
  count(*) AS total
FROM public._rls_test_results;

SELECT check_name, actual, expected, status
FROM public._rls_test_results
ORDER BY
  CASE WHEN status = 'FAIL' THEN 0 ELSE 1 END,
  check_name;

ROLLBACK;
