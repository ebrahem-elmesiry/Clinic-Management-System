-- ============================================================
-- Test for migration 0003 (trusted RPC + server rules)
--
-- Read the last table:
--   check_name | actual | expected | status
--   status = PASS or FAIL
--
-- Everything runs inside BEGIN ... ROLLBACK.
-- No test data is saved.
--
-- Run as postgres, but the script switches role to simulate:
--   patient / doctor / admin / inactive patient / anonymous
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- Result + id tables and helpers
-- Helpers are SECURITY INVOKER, so RPCs see the current role
-- and the JWT claims set by set_config('request.jwt.claims').
-- ------------------------------------------------------------

CREATE TABLE public._rpc_test_results (
  check_name text PRIMARY KEY,
  actual text NOT NULL,
  expected text NOT NULL,
  status text NOT NULL CHECK (status IN ('PASS', 'FAIL')),
  details text NULL
);

CREATE TABLE public._rpc_test_ids (
  key text PRIMARY KEY,
  value uuid NOT NULL
);

GRANT SELECT, INSERT, UPDATE, DELETE
ON public._rpc_test_results, public._rpc_test_ids
TO authenticated;

CREATE OR REPLACE FUNCTION public._rpc_check_value(
  p_name text,
  p_expression text,
  p_expected text
)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_actual text;
BEGIN
  EXECUTE 'SELECT (' || p_expression || ')::text' INTO v_actual;

  INSERT INTO public._rpc_test_results (check_name, actual, expected, status)
  VALUES (
    p_name,
    COALESCE(v_actual, '<null>'),
    p_expected,
    CASE WHEN v_actual IS NOT DISTINCT FROM p_expected THEN 'PASS' ELSE 'FAIL' END
  );
END;
$$;

CREATE OR REPLACE FUNCTION public._rpc_expect_success(
  p_name text,
  p_sql text
)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  EXECUTE p_sql;

  INSERT INTO public._rpc_test_results (check_name, actual, expected, status)
  VALUES (p_name, 'no error', 'no error', 'PASS');
EXCEPTION
  WHEN OTHERS THEN
    INSERT INTO public._rpc_test_results
      (check_name, actual, expected, status, details)
    VALUES (p_name, SQLERRM, 'no error', 'FAIL', SQLSTATE);
END;
$$;

CREATE OR REPLACE FUNCTION public._rpc_capture_uuid(
  p_name text,
  p_sql text,
  p_key text
)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_value uuid;
BEGIN
  EXECUTE p_sql INTO v_value;

  INSERT INTO public._rpc_test_ids (key, value)
  VALUES (p_key, v_value)
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

  INSERT INTO public._rpc_test_results (check_name, actual, expected, status)
  VALUES (p_name, 'id captured', 'id captured', 'PASS');
EXCEPTION
  WHEN OTHERS THEN
    INSERT INTO public._rpc_test_results
      (check_name, actual, expected, status, details)
    VALUES (p_name, SQLERRM, 'id captured', 'FAIL', SQLSTATE);
END;
$$;

CREATE OR REPLACE FUNCTION public._rpc_capture_jsonb_id(
  p_name text,
  p_sql text,
  p_key text
)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_payload jsonb;
  v_value uuid;
BEGIN
  EXECUTE p_sql INTO v_payload;
  v_value := (v_payload->>'id')::uuid;

  INSERT INTO public._rpc_test_ids (key, value)
  VALUES (p_key, v_value)
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

  INSERT INTO public._rpc_test_results (check_name, actual, expected, status)
  VALUES (p_name, 'id captured', 'id captured', 'PASS');
EXCEPTION
  WHEN OTHERS THEN
    INSERT INTO public._rpc_test_results
      (check_name, actual, expected, status, details)
    VALUES (p_name, SQLERRM, 'id captured', 'FAIL', SQLSTATE);
END;
$$;

CREATE OR REPLACE FUNCTION public._rpc_expect_error(
  p_name text,
  p_sql text,
  p_expected_prefix text
)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  EXECUTE p_sql;

  INSERT INTO public._rpc_test_results
    (check_name, actual, expected, status, details)
  VALUES (p_name, 'no error', p_expected_prefix || '...', 'FAIL', NULL);
EXCEPTION
  WHEN OTHERS THEN
    INSERT INTO public._rpc_test_results
      (check_name, actual, expected, status, details)
    VALUES (
      p_name,
      SQLERRM,
      p_expected_prefix || '...',
      CASE WHEN SQLERRM LIKE p_expected_prefix || '%' THEN 'PASS' ELSE 'FAIL' END,
      SQLSTATE
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public._rpc_check_value(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public._rpc_expect_success(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public._rpc_capture_uuid(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public._rpc_capture_jsonb_id(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public._rpc_expect_error(text, text, text) TO authenticated;

-- ------------------------------------------------------------
-- Test data
-- ------------------------------------------------------------

INSERT INTO auth.users (id) VALUES
  ('11111111-1111-1111-1111-111111111111'), -- patient A
  ('22222222-2222-2222-2222-222222222222'), -- patient B
  ('33333333-3333-3333-3333-333333333333'), -- inactive patient D
  ('55555555-5555-5555-5555-555555555555'), -- doctor A
  ('66666666-6666-6666-6666-666666666666'), -- doctor B
  ('77777777-7777-7777-7777-777777777777'), -- admin
  ('78787878-7878-7878-7878-787878787878'), -- admin 2
  ('88888888-8888-8888-8888-888888888888'), -- new patient
  ('99999999-9999-9999-9999-999999999999'), -- new doctor (free specialty)
  ('9a9a9a9a-9a9a-9a9a-9a9a-9a9a9a9a9a9a'), -- new doctor (duplicate specialty)
  ('9b9b9b9b-9b9b-9b9b-9b9b-9b9b9b9b9b9b')  -- invalid patient
ON CONFLICT (id) DO NOTHING;

-- Self-registration candidates: auth.users rows with a phone and no profile.
INSERT INTO auth.users (id, phone) VALUES
  ('9c9c9c9c-9c9c-9c9c-9c9c-9c9c9c9c9c9c', '+201513456789'),
  ('9d9d9d9d-9d9d-9d9d-9d9d-9d9d9d9d9d9d', '+201013456780')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, name, role, is_active) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Patient A', 'patient', true),
  ('22222222-2222-2222-2222-222222222222', 'Patient B', 'patient', true),
  ('33333333-3333-3333-3333-333333333333', 'Patient D Inactive', 'patient', false),
  ('55555555-5555-5555-5555-555555555555', 'Doctor A', 'doctor', true),
  ('66666666-6666-6666-6666-666666666666', 'Doctor B', 'doctor', true),
  ('77777777-7777-7777-7777-777777777777', 'Admin', 'admin', true),
  ('78787878-7878-7878-7878-787878787878', 'Admin 2', 'admin', true);

INSERT INTO public.patients (id, profile_id, phone, date_of_birth, gender) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', '+201012345678', '1990-01-01', 'male'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', '+201112345678', '1991-01-01', 'female'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', '33333333-3333-3333-3333-333333333333', '+201512345678', '1993-01-01', 'female');

INSERT INTO public.specialties (id, name, consultation_price, follow_up_price, is_active) VALUES
  ('99999999-9999-9999-9999-999999999991', 'Cardiology', 100, 50, true),
  ('99999999-9999-9999-9999-999999999992', 'Dermatology', 100, 50, true),
  ('99999999-9999-9999-9999-999999999993', 'Inactive Specialty', 100, 50, false),
  ('99999999-9999-9999-9999-999999999994', 'Free Specialty', 120, 60, true);

INSERT INTO public.doctors (id, profile_id, specialty_id) VALUES
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', '55555555-5555-5555-5555-555555555555', '99999999-9999-9999-9999-999999999991'),
  ('ffffffff-ffff-ffff-ffff-ffffffffffff', '66666666-6666-6666-6666-666666666666', '99999999-9999-9999-9999-999999999992');

INSERT INTO public.clinic
  (id, name, description, phone, address, working_days, opening_time, closing_time, duration, buffer_time, timezone)
VALUES
  ('12121212-1212-1212-1212-121212121212', 'Test Clinic', 'Test description', '01000000000', 'Test address',
   ARRAY['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'],
   '00:00', '23:59', 30, 10, 'Africa/Cairo');

-- One appointment that is "now" for the whole day, used to test start/complete.
WITH inserted AS (
  INSERT INTO public.appointments
    (patient_id, doctor_id, specialty_id, date, start_time, end_time, type, status, appointment_price)
  VALUES
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
     'ffffffff-ffff-ffff-ffff-ffffffffffff',
     '99999999-9999-9999-9999-999999999992',
     (now() AT TIME ZONE 'Africa/Cairo')::date,
     '00:00:01', '23:59:59.999999', 'regular', 'confirmed', 100)
  RETURNING id
)
INSERT INTO public._rpc_test_ids (key, value)
SELECT 'life_appt', id FROM inserted;

-- An appointment that already ended (start must fail).
WITH inserted AS (
  INSERT INTO public.appointments
    (patient_id, doctor_id, specialty_id, date, start_time, end_time, type, status, appointment_price)
  VALUES
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
     'ffffffff-ffff-ffff-ffff-ffffffffffff',
     '99999999-9999-9999-9999-999999999992',
     (now() AT TIME ZONE 'Africa/Cairo')::date,
     '00:00:02', '00:00:02.000001', 'regular', 'confirmed', 100)
  RETURNING id
)
INSERT INTO public._rpc_test_ids (key, value)
SELECT 'ended_appt', id FROM inserted;

-- Appointment that starts in the future (start must fail).
WITH inserted AS (
  INSERT INTO public.appointments
    (patient_id, doctor_id, specialty_id, date, start_time, end_time, type, status, appointment_price)
  VALUES
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
     'ffffffff-ffff-ffff-ffff-ffffffffffff',
     '99999999-9999-9999-9999-999999999992',
     ((now() AT TIME ZONE 'Africa/Cairo')::date + 30),
     '00:00:01', '23:59:59', 'regular', 'confirmed', 100)
  RETURNING id
)
INSERT INTO public._rpc_test_ids (key, value)
SELECT 'future_appt', id FROM inserted;

-- Appointment ending exactly at the current time (start must fail).
WITH inserted AS (
  INSERT INTO public.appointments
    (patient_id, doctor_id, specialty_id, date, start_time, end_time, type, status, appointment_price)
  VALUES
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
     'ffffffff-ffff-ffff-ffff-ffffffffffff',
     '99999999-9999-9999-9999-999999999992',
     (now() AT TIME ZONE 'Africa/Cairo')::date,
     '00:00:03',
     (now() AT TIME ZONE 'Africa/Cairo')::time,
     'regular', 'confirmed', 100)
  RETURNING id
)
INSERT INTO public._rpc_test_ids (key, value)
SELECT 'boundary_appt', id FROM inserted;

-- In-progress appointment used to test same-day follow-up rejection.
WITH inserted AS (
  INSERT INTO public.appointments
    (patient_id, doctor_id, specialty_id, date, start_time, end_time, type, status, appointment_price)
  VALUES
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
     'ffffffff-ffff-ffff-ffff-ffffffffffff',
     '99999999-9999-9999-9999-999999999992',
     (now() AT TIME ZONE 'Africa/Cairo')::date,
     '00:00:04', '23:59:59', 'regular', 'in_progress', 100)
  RETURNING id
)
INSERT INTO public._rpc_test_ids (key, value)
SELECT 'followup_source_appt', id FROM inserted;

-- In-progress appointment cancelled by its doctor.
WITH inserted AS (
  INSERT INTO public.appointments
    (patient_id, doctor_id, specialty_id, date, start_time, end_time, type, status, appointment_price)
  VALUES
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
     'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
     '99999999-9999-9999-9999-999999999991',
     ((now() AT TIME ZONE 'Africa/Cairo')::date + 1),
     '15:00', '15:30', 'regular', 'in_progress', 100)
  RETURNING id
)
INSERT INTO public._rpc_test_ids (key, value)
SELECT 'inprogress_appt', id FROM inserted;

-- In-progress appointment cancelled by the admin.
WITH inserted AS (
  INSERT INTO public.appointments
    (patient_id, doctor_id, specialty_id, date, start_time, end_time, type, status, appointment_price)
  VALUES
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
     'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
     '99999999-9999-9999-9999-999999999991',
     ((now() AT TIME ZONE 'Africa/Cairo')::date + 2),
     '15:00', '15:30', 'regular', 'in_progress', 100)
  RETURNING id
)
INSERT INTO public._rpc_test_ids (key, value)
SELECT 'inprogress_admin_appt', id FROM inserted;

-- Patient B disabled medicine notifications only.
INSERT INTO public.notification_preferences (user_id, notification_type, enabled) VALUES
  ('22222222-2222-2222-2222-222222222222', 'medicine', false);

-- Admin disabled appointment notifications only.
INSERT INTO public.notification_preferences (user_id, notification_type, enabled) VALUES
  ('77777777-7777-7777-7777-777777777777', 'appointments', false);

-- ------------------------------------------------------------
-- Metadata checks (still postgres)
-- ------------------------------------------------------------

SELECT public._rpc_check_value(
  'rpc_function_count',
  $q$SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname IN (
       '_require_actor', '_get_clinic', '_assert_bookable_time',
       '_assert_slot_available', '_notify_profile', '_notify_admins',
       '_book_appointment',
       'create_appointment', 'cancel_appointment', 'start_appointment',
       'complete_visit', 'replace_medicine', 'disable_medicine',
       'create_patient_account', 'create_doctor_account', 'disable_account'
     )$q$,
  '16'
);

SELECT public._rpc_check_value(
  'rpc_functions_are_security_definer',
  $q$SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname IN (
       '_require_actor', '_get_clinic', '_assert_bookable_time',
       '_assert_slot_available', '_notify_profile', '_notify_admins',
       '_book_appointment',
       'create_appointment', 'cancel_appointment', 'start_appointment',
       'complete_visit', 'replace_medicine', 'disable_medicine',
       'create_patient_account', 'create_doctor_account', 'disable_account'
     ) AND p.prosecdef$q$,
  '16'
);

SELECT public._rpc_check_value(
  'public_rpcs_executable_by_authenticated',
  $q$SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname IN (
       'create_appointment', 'cancel_appointment', 'start_appointment',
       'complete_visit', 'replace_medicine', 'disable_medicine',
       'create_patient_account', 'create_doctor_account', 'disable_account'
     ) AND has_function_privilege('authenticated', p.oid, 'EXECUTE')$q$,
  '9'
);

SELECT public._rpc_check_value(
  'public_rpcs_not_executable_by_anon',
  $q$SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname IN (
       'create_appointment', 'cancel_appointment', 'start_appointment',
       'complete_visit', 'replace_medicine', 'disable_medicine',
       'create_patient_account', 'create_doctor_account', 'disable_account'
     ) AND has_function_privilege('anon', p.oid, 'EXECUTE')$q$,
  '0'
);

SELECT public._rpc_check_value(
  'internal_helpers_not_executable_by_authenticated',
  $q$SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname IN (
       '_require_actor', '_get_clinic', '_assert_bookable_time',
       '_assert_slot_available', '_notify_profile', '_notify_admins',
       '_book_appointment'
     ) AND has_function_privilege('authenticated', p.oid, 'EXECUTE')$q$,
  '0'
);

-- ------------------------------------------------------------
-- Patient A
-- ------------------------------------------------------------

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rpc_capture_jsonb_id(
  'patient_creates_appointment',
  $q$SELECT public.create_appointment(
    '99999999-9999-9999-9999-999999999991'::uuid,
    (current_date + 1)::date,
    '10:00'::time,
    'Checkup'
  )$q$,
  'appt1'
);

SELECT public._rpc_capture_jsonb_id(
  'patient_creates_second_appointment',
  $q$SELECT public.create_appointment(
    '99999999-9999-9999-9999-999999999991'::uuid,
    (current_date + 1)::date,
    '11:00'::time,
    NULL
  )$q$,
  'appt2'
);

SELECT public._rpc_capture_jsonb_id(
  'patient_creates_fourth_appointment',
  $q$SELECT public.create_appointment(
    '99999999-9999-9999-9999-999999999991'::uuid,
    (current_date + 1)::date,
    '13:00'::time,
    NULL
  )$q$,
  'appt5'
);

SELECT public._rpc_capture_jsonb_id(
  'patient_creates_sixth_appointment',
  $q$SELECT public.create_appointment(
    '99999999-9999-9999-9999-999999999991'::uuid,
    (current_date + 1)::date,
    '14:00'::time,
    NULL
  )$q$,
  'appt6'
);

SELECT public._rpc_check_value(
  'created_appointment_is_confirmed',
  $q$SELECT status FROM public.appointments WHERE id = (SELECT value FROM public._rpc_test_ids WHERE key = 'appt1')$q$,
  'confirmed'
);

SELECT public._rpc_check_value(
  'created_appointment_is_regular',
  $q$SELECT type FROM public.appointments WHERE id = (SELECT value FROM public._rpc_test_ids WHERE key = 'appt1')$q$,
  'regular'
);

SELECT public._rpc_check_value(
  'created_appointment_price_snapshot',
  $q$SELECT appointment_price FROM public.appointments WHERE id = (SELECT value FROM public._rpc_test_ids WHERE key = 'appt1')$q$,
  '100'
);

SELECT public._rpc_check_value(
  'created_appointment_end_time',
  $q$SELECT to_char(end_time, 'HH24:MI') FROM public.appointments WHERE id = (SELECT value FROM public._rpc_test_ids WHERE key = 'appt1')$q$,
  '10:30'
);

SELECT public._rpc_check_value(
  'patient_got_appointment_notification',
  $q$SELECT count(*) FROM public.notifications
     WHERE profile_id = '11111111-1111-1111-1111-111111111111'
       AND type = 'appointment_created'$q$,
  '4'
);

SELECT public._rpc_check_value(
  'admin_appointment_notifications_disabled',
  $q$SELECT count(*) FROM public.notifications
     WHERE profile_id = '77777777-7777-7777-7777-777777777777'
       AND type = 'appointment_created'$q$,
  '0'
);

SELECT public._rpc_expect_error(
  'patient_cannot_double_book_doctor',
  $q$SELECT public.create_appointment(
    '99999999-9999-9999-9999-999999999991'::uuid,
    (current_date + 1)::date,
    '10:00'::time,
    NULL
  )$q$,
  'SLOT_TAKEN'
);

SELECT public._rpc_expect_error(
  'patient_cannot_double_book_another_doctor',
  $q$SELECT public.create_appointment(
    '99999999-9999-9999-9999-999999999992'::uuid,
    (current_date + 1)::date,
    '14:00'::time,
    NULL
  )$q$,
  'SLOT_TAKEN'
);

SELECT public._rpc_expect_error(
  'doctor_buffer_time_is_enforced',
  $q$SELECT public.create_appointment(
    '99999999-9999-9999-9999-999999999991'::uuid,
    (current_date + 1)::date,
    '13:30'::time,
    NULL
  )$q$,
  'SLOT_TAKEN'
);

SELECT public._rpc_check_value(
  'created_appointment_doctor_derived_from_specialty',
  $q$SELECT doctor_id FROM public.appointments WHERE id = (SELECT value FROM public._rpc_test_ids WHERE key = 'appt1')$q$,
  'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'
);

SELECT public._rpc_expect_error(
  'patient_cannot_use_inactive_specialty',
  $q$SELECT public.create_appointment(
    '99999999-9999-9999-9999-999999999993'::uuid,
    (current_date + 1)::date,
    '16:00'::time,
    NULL
  )$q$,
  'INVALID_INPUT'
);

SELECT public._rpc_expect_error(
  'patient_cannot_book_in_the_past',
  $q$SELECT public.create_appointment(
    '99999999-9999-9999-9999-999999999991'::uuid,
    (current_date - 1)::date,
    '10:00'::time,
    NULL
  )$q$,
  'INVALID_INPUT'
);

SELECT public._rpc_expect_success(
  'patient_cancels_own_appointment',
  $q$SELECT public.cancel_appointment(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'appt1'),
    'DOCTOR_NO_SHOW'
  )$q$
);

SELECT public._rpc_check_value(
  'patient_cancel_reason_is_forced',
  $q$SELECT cancellation_reason FROM public.appointments WHERE id = (SELECT value FROM public._rpc_test_ids WHERE key = 'appt1')$q$,
  'PATIENT_CANNOT_ATTEND'
);

SELECT public._rpc_check_value(
  'patient_cancel_keeps_row',
  $q$SELECT status FROM public.appointments WHERE id = (SELECT value FROM public._rpc_test_ids WHERE key = 'appt1')$q$,
  'cancelled'
);

SELECT public._rpc_expect_error(
  'patient_cannot_cancel_twice',
  $q$SELECT public.cancel_appointment(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'appt1'),
    NULL
  )$q$,
  'INVALID_STATE'
);

SELECT public._rpc_expect_error(
  'patient_cannot_cancel_other_patient_appointment',
  $q$SELECT public.cancel_appointment(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'life_appt'),
    NULL
  )$q$,
  'FORBIDDEN'
);

-- ------------------------------------------------------------
-- Patient B
-- ------------------------------------------------------------

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rpc_capture_jsonb_id(
  'patient_b_creates_appointment',
  $q$SELECT public.create_appointment(
    '99999999-9999-9999-9999-999999999991'::uuid,
    (current_date + 1)::date,
    '12:00'::time,
    NULL
  )$q$,
  'appt3'
);

SELECT public._rpc_expect_error(
  'doctor_slot_conflict_is_blocked',
  $q$SELECT public.create_appointment(
    '99999999-9999-9999-9999-999999999991'::uuid,
    (current_date + 1)::date,
    '14:00'::time,
    NULL
  )$q$,
  'SLOT_TAKEN'
);

SELECT public._rpc_expect_error(
  'patient_cannot_book_unknown_specialty',
  $q$SELECT public.create_appointment(
    '99999999-9999-9999-9999-999999999995'::uuid,
    (current_date + 1)::date,
    '15:00'::time,
    NULL
  )$q$,
  'INVALID_INPUT'
);

-- ------------------------------------------------------------
-- Doctor A
-- ------------------------------------------------------------

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"55555555-5555-5555-5555-555555555555"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rpc_check_value(
  'doctor_got_appointment_notification',
  $q$SELECT count(*) FROM public.notifications
     WHERE profile_id = '55555555-5555-5555-5555-555555555555'
       AND type = 'appointment_created'$q$,
  '5'
);

SELECT public._rpc_expect_success(
  'doctor_cancels_own_appointment',
  $q$SELECT public.cancel_appointment(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'appt2'),
    'PATIENT_CANNOT_ATTEND'
  )$q$
);

SELECT public._rpc_check_value(
  'doctor_cancel_reason_is_forced',
  $q$SELECT cancellation_reason FROM public.appointments WHERE id = (SELECT value FROM public._rpc_test_ids WHERE key = 'appt2')$q$,
  'PATIENT_NO_SHOW'
);

SELECT public._rpc_expect_success(
  'doctor_cancels_in_progress_appointment',
  $q$SELECT public.cancel_appointment(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'inprogress_appt'),
    NULL
  )$q$
);

SELECT public._rpc_check_value(
  'doctor_cancel_in_progress_reason_is_forced',
  $q$SELECT cancellation_reason FROM public.appointments WHERE id = (SELECT value FROM public._rpc_test_ids WHERE key = 'inprogress_appt')$q$,
  'PATIENT_NO_SHOW'
);

SELECT public._rpc_expect_error(
  'doctor_cannot_cancel_another_doctors_appointment',
  $q$SELECT public.cancel_appointment(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'ended_appt'),
    NULL
  )$q$,
  'FORBIDDEN'
);

SELECT public._rpc_expect_error(
  'doctor_cannot_start_another_doctors_appointment',
  $q$SELECT public.start_appointment(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'life_appt')
  )$q$,
  'FORBIDDEN'
);

-- ------------------------------------------------------------
-- Admin
-- ------------------------------------------------------------

RESET ROLE;

-- Enable admin appointment notifications so later recipient checks are real.
UPDATE public.notification_preferences
SET enabled = true
WHERE user_id = '77777777-7777-7777-7777-777777777777'
  AND notification_type = 'appointments';

SELECT set_config('request.jwt.claims', '{"sub":"77777777-7777-7777-7777-777777777777"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rpc_expect_success(
  'admin_cancels_appointment_with_reason',
  $q$SELECT public.cancel_appointment(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'appt5'),
    'PATIENT_NO_SHOW'
  )$q$
);

SELECT public._rpc_check_value(
  'admin_cancel_reason_saved',
  $q$SELECT cancellation_reason FROM public.appointments WHERE id = (SELECT value FROM public._rpc_test_ids WHERE key = 'appt5')$q$,
  'PATIENT_NO_SHOW'
);

SELECT public._rpc_expect_success(
  'admin_cancels_in_progress_appointment',
  $q$SELECT public.cancel_appointment(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'inprogress_admin_appt'),
    'DOCTOR_NO_SHOW'
  )$q$
);

SELECT public._rpc_check_value(
  'admin_cancel_in_progress_reason_saved',
  $q$SELECT cancellation_reason FROM public.appointments WHERE id = (SELECT value FROM public._rpc_test_ids WHERE key = 'inprogress_admin_appt')$q$,
  'DOCTOR_NO_SHOW'
);

SELECT public._rpc_expect_error(
  'admin_cancel_requires_reason',
  $q$SELECT public.cancel_appointment(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'appt6'),
    NULL
  )$q$,
  'INVALID_INPUT'
);

SELECT public._rpc_expect_error(
  'admin_cancel_rejects_unknown_reason',
  $q$SELECT public.cancel_appointment(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'appt6'),
    'NOT_A_REASON'
  )$q$,
  'INVALID_INPUT'
);

SELECT public._rpc_expect_error(
  'admin_cancel_rejects_patient_reason',
  $q$SELECT public.cancel_appointment(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'appt6'),
    'PATIENT_CANNOT_ATTEND'
  )$q$,
  'INVALID_INPUT'
);

SELECT public._rpc_expect_error(
  'admin_cannot_create_appointment',
  $q$SELECT public.create_appointment(
    '99999999-9999-9999-9999-999999999991'::uuid,
    (current_date + 1)::date,
    '17:00'::time,
    NULL
  )$q$,
  'FORBIDDEN'
);

-- ------------------------------------------------------------
-- Inactive patient
-- ------------------------------------------------------------

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rpc_expect_error(
  'inactive_patient_cannot_create_appointment',
  $q$SELECT public.create_appointment(
    '99999999-9999-9999-9999-999999999991'::uuid,
    (current_date + 1)::date,
    '17:00'::time,
    NULL
  )$q$,
  'ACCOUNT_DISABLED'
);

-- ------------------------------------------------------------
-- Doctor B: start + complete visit
-- ------------------------------------------------------------

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"66666666-6666-6666-6666-666666666666"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rpc_expect_error(
  'doctor_cannot_start_before_scheduled_time',
  $q$SELECT public.start_appointment(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'future_appt')
  )$q$,
  'INVALID_STATE'
);

SELECT public._rpc_expect_error(
  'doctor_cannot_start_at_scheduled_end',
  $q$SELECT public.start_appointment(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'boundary_appt')
  )$q$,
  'INVALID_STATE'
);

SELECT public._rpc_expect_success(
  'doctor_starts_own_appointment',
  $q$SELECT public.start_appointment(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'life_appt')
  )$q$
);

SELECT public._rpc_check_value(
  'started_appointment_status',
  $q$SELECT status FROM public.appointments WHERE id = (SELECT value FROM public._rpc_test_ids WHERE key = 'life_appt')$q$,
  'in_progress'
);

SELECT public._rpc_expect_error(
  'doctor_cannot_start_twice',
  $q$SELECT public.start_appointment(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'life_appt')
  )$q$,
  'INVALID_STATE'
);

SELECT public._rpc_expect_error(
  'doctor_cannot_start_ended_appointment',
  $q$SELECT public.start_appointment(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'ended_appt')
  )$q$,
  'INVALID_STATE'
);

SELECT public._rpc_expect_success(
  'doctor_completes_visit_with_vitals_medicine_follow_up',
  $q$SELECT public.complete_visit(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'life_appt'),
    'Flu',
    'Drink fluids and rest',
    '{"temperature": 38.2, "blood_pressure": "120/80", "blood_sugar": 95, "weight": 70, "blood_type": "O+"}'::jsonb,
    '[{"name":"Paracetamol","dosage":"500mg","frequency":"twice daily","duration":"5 days"},{"name":"Ibuprofen","dosage":"200mg","frequency":"daily","duration":"2 days"}]'::jsonb,
    jsonb_build_object('date', (current_date + 2)::text, 'start_time', '09:00', 'reason', 'Follow up')
  )$q$
);

SELECT public._rpc_check_value(
  'completed_appointment_status',
  $q$SELECT status FROM public.appointments WHERE id = (SELECT value FROM public._rpc_test_ids WHERE key = 'life_appt')$q$,
  'completed'
);

SELECT public._rpc_check_value(
  'visit_created',
  $q$SELECT count(*) FROM public.visits WHERE appointment_id = (SELECT value FROM public._rpc_test_ids WHERE key = 'life_appt')$q$,
  '1'
);

SELECT public._rpc_check_value(
  'visit_diagnosis_saved',
  $q$SELECT diagnosis FROM public.visits WHERE appointment_id = (SELECT value FROM public._rpc_test_ids WHERE key = 'life_appt')$q$,
  'Flu'
);

SELECT public._rpc_check_value(
  'vitals_created',
  $q$SELECT count(*) FROM public.vitals WHERE visit_id = (SELECT id FROM public.visits WHERE appointment_id = (SELECT value FROM public._rpc_test_ids WHERE key = 'life_appt'))$q$,
  '1'
);

SELECT public._rpc_check_value(
  'medicine_created',
  $q$SELECT count(*) FROM public.medicine WHERE visit_id = (SELECT id FROM public.visits WHERE appointment_id = (SELECT value FROM public._rpc_test_ids WHERE key = 'life_appt'))$q$,
  '2'
);

SELECT public._rpc_check_value(
  'follow_up_created',
  $q$SELECT count(*) FROM public.appointments
     WHERE type = 'follow_up'
       AND parent_appointment_id = (SELECT value FROM public._rpc_test_ids WHERE key = 'life_appt')$q$,
  '1'
);

SELECT public._rpc_check_value(
  'follow_up_uses_specialty_follow_up_price',
  $q$SELECT appointment_price FROM public.appointments
     WHERE type = 'follow_up'
       AND parent_appointment_id = (SELECT value FROM public._rpc_test_ids WHERE key = 'life_appt')$q$,
  '50'
);

SELECT public._rpc_expect_error(
  'follow_up_same_day_is_blocked',
  $q$SELECT public.complete_visit(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'followup_source_appt'),
    'Check',
    NULL, NULL, NULL,
    jsonb_build_object(
      'date', to_char((now() AT TIME ZONE 'Africa/Cairo')::date, 'YYYY-MM-DD'),
      'start_time', '23:00',
      'reason', 'Too soon'
    )
  )$q$,
  'INVALID_INPUT'
);

SELECT public._rpc_check_value(
  'same_day_follow_up_visit_rolled_back',
  $q$SELECT count(*) FROM public.visits
     WHERE appointment_id = (SELECT value FROM public._rpc_test_ids WHERE key = 'followup_source_appt')$q$,
  '0'
);

RESET ROLE;

SELECT public._rpc_check_value(
  'patient_got_follow_up_notification',
  $q$SELECT count(*) FROM public.notifications
     WHERE profile_id = '22222222-2222-2222-2222-222222222222'
       AND type = 'follow_up_created'$q$,
  '1'
);

SELECT public._rpc_check_value(
  'admin_got_follow_up_notification',
  $q$SELECT count(*) FROM public.notifications
     WHERE profile_id = '77777777-7777-7777-7777-777777777777'
       AND type = 'follow_up_created'$q$,
  '1'
);

SELECT public._rpc_check_value(
  'doctor_did_not_get_follow_up_notification',
  $q$SELECT count(*) FROM public.notifications
     WHERE profile_id = '66666666-6666-6666-6666-666666666666'
       AND type = 'follow_up_created'$q$,
  '0'
);

SELECT public._rpc_check_value(
  'cancellation_recipients_exclude_canceller',
  $q$SELECT count(*) FROM public.notifications n
     WHERE n.type = 'appointment_cancelled'
       AND n.appointment_id IN (
         SELECT value FROM public._rpc_test_ids
         WHERE key IN ('appt1', 'appt2', 'inprogress_appt')
       )
       AND (
         (n.appointment_id = (SELECT value FROM public._rpc_test_ids WHERE key = 'appt1')
          AND n.profile_id IN ('11111111-1111-1111-1111-111111111111', '55555555-5555-5555-5555-555555555555'))
         OR (n.appointment_id = (SELECT value FROM public._rpc_test_ids WHERE key = 'appt2')
          AND n.profile_id IN ('11111111-1111-1111-1111-111111111111', '55555555-5555-5555-5555-555555555555'))
         OR (n.appointment_id = (SELECT value FROM public._rpc_test_ids WHERE key = 'inprogress_appt')
          AND n.profile_id IN ('11111111-1111-1111-1111-111111111111', '55555555-5555-5555-5555-555555555555'))
       )
       AND (
         (n.appointment_id = (SELECT value FROM public._rpc_test_ids WHERE key = 'appt1')
          AND n.profile_id = '11111111-1111-1111-1111-111111111111')
         OR (n.appointment_id = (SELECT value FROM public._rpc_test_ids WHERE key = 'appt2')
          AND n.profile_id = '55555555-5555-5555-5555-555555555555')
         OR (n.appointment_id = (SELECT value FROM public._rpc_test_ids WHERE key = 'inprogress_appt')
          AND n.profile_id = '55555555-5555-5555-5555-555555555555')
       )$q$,
  '0'
);

SELECT public._rpc_check_value(
  'cancellation_notifies_other_party',
  $q$SELECT count(*) FROM public.notifications n
     WHERE n.type = 'appointment_cancelled'
       AND (
         (n.appointment_id = (SELECT value FROM public._rpc_test_ids WHERE key = 'appt1')
          AND n.profile_id = '55555555-5555-5555-5555-555555555555')
         OR (n.appointment_id = (SELECT value FROM public._rpc_test_ids WHERE key = 'appt2')
          AND n.profile_id = '11111111-1111-1111-1111-111111111111')
         OR (n.appointment_id = (SELECT value FROM public._rpc_test_ids WHERE key = 'inprogress_appt')
          AND n.profile_id = '11111111-1111-1111-1111-111111111111')
       )$q$,
  '3'
);

SELECT public._rpc_check_value(
  'admin_cancellation_recipients',
  $q$SELECT count(*) FROM public.notifications n
     WHERE n.type = 'appointment_cancelled'
       AND n.appointment_id = (SELECT value FROM public._rpc_test_ids WHERE key = 'appt5')
       AND n.profile_id IN ('11111111-1111-1111-1111-111111111111', '55555555-5555-5555-5555-555555555555')$q$,
  '2'
);

SELECT public._rpc_check_value(
  'admin_canceller_gets_no_notification',
  $q$SELECT count(*) FROM public.notifications n
     WHERE n.type = 'appointment_cancelled'
       AND n.appointment_id IN (
         SELECT value FROM public._rpc_test_ids
         WHERE key IN ('appt5', 'inprogress_admin_appt')
       )
       AND n.profile_id = '77777777-7777-7777-7777-777777777777'$q$,
  '0'
);

SELECT public._rpc_check_value(
  'admin_cancel_in_progress_notifies_patient_and_doctor',
  $q$SELECT count(*) FROM public.notifications n
     WHERE n.type = 'appointment_cancelled'
       AND n.appointment_id = (SELECT value FROM public._rpc_test_ids WHERE key = 'inprogress_admin_appt')
       AND n.profile_id IN ('11111111-1111-1111-1111-111111111111', '55555555-5555-5555-5555-555555555555')$q$,
  '2'
);

SELECT set_config('request.jwt.claims', '{"sub":"66666666-6666-6666-6666-666666666666"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rpc_expect_error(
  'doctor_cannot_complete_visit_twice',
  $q$SELECT public.complete_visit(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'life_appt'),
    'Flu again'
  )$q$,
  'INVALID_STATE'
);

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"55555555-5555-5555-5555-555555555555"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rpc_expect_error(
  'doctor_cannot_complete_another_doctors_visit',
  $q$SELECT public.complete_visit(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'life_appt'),
    'Hacked'
  )$q$,
  'FORBIDDEN'
);

-- Store medicine ids as postgres.
RESET ROLE;

INSERT INTO public._rpc_test_ids (key, value)
SELECT 'med1', m.id
FROM public.medicine m
JOIN public.visits v ON v.id = m.visit_id
WHERE v.appointment_id = (SELECT value FROM public._rpc_test_ids WHERE key = 'life_appt')
  AND m.name = 'Paracetamol';

INSERT INTO public._rpc_test_ids (key, value)
SELECT 'med2', m.id
FROM public.medicine m
JOIN public.visits v ON v.id = m.visit_id
WHERE v.appointment_id = (SELECT value FROM public._rpc_test_ids WHERE key = 'life_appt')
  AND m.name = 'Ibuprofen';

-- ------------------------------------------------------------
-- Medicine versioning
-- ------------------------------------------------------------

SELECT set_config('request.jwt.claims', '{"sub":"66666666-6666-6666-6666-666666666666"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rpc_capture_uuid(
  'doctor_replaces_medicine',
  $q$SELECT public.replace_medicine(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'med1'),
    'Paracetamol Extra',
    '1g',
    'three times daily',
    '4 days',
    'After food'
  )$q$,
  'med1_new'
);

SELECT public._rpc_check_value(
  'old_medicine_is_inactive',
  $q$SELECT is_active FROM public.medicine WHERE id = (SELECT value FROM public._rpc_test_ids WHERE key = 'med1')$q$,
  'false'
);

SELECT public._rpc_check_value(
  'replacement_medicine_is_active',
  $q$SELECT is_active FROM public.medicine WHERE id = (SELECT value FROM public._rpc_test_ids WHERE key = 'med1_new')$q$,
  'true'
);

SELECT public._rpc_check_value(
  'replacement_keeps_same_visit',
  $q$SELECT count(*) FROM public.medicine
     WHERE id IN (
       SELECT value FROM public._rpc_test_ids WHERE key IN ('med1', 'med1_new')
     )
     AND visit_id = (
       SELECT visit_id FROM public.medicine WHERE id = (SELECT value FROM public._rpc_test_ids WHERE key = 'med1')
     )$q$,
  '2'
);

SELECT public._rpc_expect_error(
  'doctor_cannot_replace_inactive_medicine',
  $q$SELECT public.replace_medicine(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'med1'),
    'Should Fail',
    '1 tab',
    'daily',
    '1 day'
  )$q$,
  'INVALID_STATE'
);

SELECT public._rpc_expect_success(
  'doctor_disables_medicine',
  $q$SELECT public.disable_medicine(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'med2')
  )$q$
);

SELECT public._rpc_check_value(
  'disabled_medicine_is_inactive',
  $q$SELECT is_active FROM public.medicine WHERE id = (SELECT value FROM public._rpc_test_ids WHERE key = 'med2')$q$,
  'false'
);

SELECT public._rpc_expect_error(
  'doctor_cannot_disable_twice',
  $q$SELECT public.disable_medicine(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'med2')
  )$q$,
  'INVALID_STATE'
);

SELECT public._rpc_check_value(
  'active_medicine_kept_for_history',
  $q$SELECT count(*) FROM public.medicine
     WHERE visit_id = (SELECT id FROM public.visits WHERE appointment_id = (SELECT value FROM public._rpc_test_ids WHERE key = 'life_appt'))$q$,
  '3'
);

SELECT public._rpc_check_value(
  'medicine_notifications_respect_preference',
  $q$SELECT count(*) FROM public.notifications
     WHERE profile_id = '22222222-2222-2222-2222-222222222222'
       AND type IN ('medicine_updated', 'medicine_disabled')$q$,
  '0'
);

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"55555555-5555-5555-5555-555555555555"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rpc_expect_error(
  'other_doctor_cannot_replace_medicine',
  $q$SELECT public.replace_medicine(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'med1_new'),
    'Hacked',
    '1 tab',
    'daily',
    '1 day'
  )$q$,
  'NOT_FOUND'
);

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rpc_check_value(
  'patient_sees_only_active_medicine',
  $q$SELECT count(*) FROM public.medicine$q$,
  '1'
);

SELECT public._rpc_expect_error(
  'patient_cannot_disable_medicine',
  $q$SELECT public.disable_medicine(
    (SELECT value FROM public._rpc_test_ids WHERE key = 'med1_new')
  )$q$,
  'FORBIDDEN'
);

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"66666666-6666-6666-6666-666666666666"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rpc_check_value(
  'doctor_sees_all_medicine_versions',
  $q$SELECT count(*) FROM public.medicine$q$,
  '3'
);

-- ------------------------------------------------------------
-- Accounts
-- ------------------------------------------------------------

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"77777777-7777-7777-7777-777777777777"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rpc_capture_uuid(
  'admin_creates_patient_profile',
  $q$SELECT public.create_patient_account(
    '88888888-8888-8888-8888-888888888888'::uuid,
    'New Patient',
    '+201212345678',
    '2000-01-01'::date,
    'male'
  )$q$,
  'new_patient'
);

SELECT public._rpc_check_value(
  'created_patient_role',
  $q$SELECT role FROM public.profiles WHERE id = '88888888-8888-8888-8888-888888888888'$q$,
  'patient'
);

SELECT public._rpc_check_value(
  'created_patient_row',
  $q$SELECT count(*) FROM public.patients WHERE profile_id = '88888888-8888-8888-8888-888888888888'$q$,
  '1'
);

SELECT public._rpc_check_value(
  'admin_got_registration_notification',
  $q$SELECT count(*) FROM public.notifications
     WHERE profile_id = '77777777-7777-7777-7777-777777777777'
       AND type = 'patient_registered'$q$,
  '1'
);

SELECT public._rpc_expect_error(
  'cannot_create_profile_twice',
  $q$SELECT public.create_patient_account(
    '88888888-8888-8888-8888-888888888888'::uuid,
    'Duplicate',
    '+201212345679',
    '2000-01-01'::date,
    'male'
  )$q$,
  'CONFLICT'
);

SELECT public._rpc_expect_error(
  'invalid_phone_is_blocked',
  $q$SELECT public.create_patient_account(
    '9b9b9b9b-9b9b-9b9b-9b9b-9b9b9b9b9b9b'::uuid,
    'Bad Phone',
    '01012345678',
    '2000-01-01'::date,
    'male'
  )$q$,
  'INVALID_INPUT'
);

-- Self registration (auth.uid() = p_profile_id)
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"9c9c9c9c-9c9c-9c9c-9c9c-9c9c9c9c9c9c"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rpc_capture_uuid(
  'self_registration_creates_patient',
  $q$SELECT public.create_patient_account(
    '9c9c9c9c-9c9c-9c9c-9c9c-9c9c9c9c9c9c'::uuid,
    'Self Patient',
    '+201513456789',
    '2001-02-03'::date,
    'female'
  )$q$,
  'self_patient'
);

SELECT public._rpc_check_value(
  'self_registered_role_is_patient',
  $q$SELECT role FROM public.profiles WHERE id = '9c9c9c9c-9c9c-9c9c-9c9c-9c9c9c9c9c9c'$q$,
  'patient'
);

SELECT public._rpc_check_value(
  'self_registered_phone_saved',
  $q$SELECT phone FROM public.patients WHERE profile_id = '9c9c9c9c-9c9c-9c9c-9c9c-9c9c9c9c9c9c'$q$,
  '+201513456789'
);

SELECT public._rpc_expect_error(
  'self_registration_cannot_repeat',
  $q$SELECT public.create_patient_account(
    '9c9c9c9c-9c9c-9c9c-9c9c-9c9c9c9c9c9c'::uuid,
    'Self Again',
    '+201513456789',
    '2001-02-03'::date,
    'female'
  )$q$,
  'CONFLICT'
);

-- Signed-in user with a different phone than the auth account
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"9d9d9d9d-9d9d-9d9d-9d9d-9d9d9d9d9d9d"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rpc_expect_error(
  'self_registration_phone_must_match',
  $q$SELECT public.create_patient_account(
    '9d9d9d9d-9d9d-9d9d-9d9d-9d9d9d9d9d9d'::uuid,
    'Wrong Phone',
    '+201113456781',
    '2001-02-03'::date,
    'male'
  )$q$,
  'FORBIDDEN'
);

-- A patient cannot create a profile for another auth user
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rpc_expect_error(
  'non_admin_cannot_create_other_patient',
  $q$SELECT public.create_patient_account(
    '9d9d9d9d-9d9d-9d9d-9d9d-9d9d9d9d9d9d'::uuid,
    'Other Patient',
    '+201013456780',
    '2001-02-03'::date,
    'male'
  )$q$,
  'FORBIDDEN'
);

-- No session (anonymous claims)
RESET ROLE;
SELECT set_config('request.jwt.claims', '{}', true);
SET LOCAL ROLE authenticated;

SELECT public._rpc_expect_error(
  'self_registration_requires_session',
  $q$SELECT public.create_patient_account(
    '9d9d9d9d-9d9d-9d9d-9d9d-9d9d9d9d9d9d'::uuid,
    'No Session',
    '+201013456780',
    '2001-02-03'::date,
    'male'
  )$q$,
  'AUTH_REQUIRED'
);

-- Self registration succeeds when the phone matches the auth account
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"9d9d9d9d-9d9d-9d9d-9d9d-9d9d9d9d9d9d"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rpc_expect_success(
  'self_registration_matches_phone',
  $q$SELECT public.create_patient_account(
    '9d9d9d9d-9d9d-9d9d-9d9d-9d9d9d9d9d9d'::uuid,
    'Second Self Patient',
    '+201013456780',
    '2001-02-03'::date,
    'male'
  )$q$
);

-- Admin flows continue below as the admin user
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"77777777-7777-7777-7777-777777777777"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rpc_capture_uuid(
  'admin_creates_doctor_profile',
  $q$SELECT public.create_doctor_account(
    '99999999-9999-9999-9999-999999999999'::uuid,
    'New Doctor',
    '99999999-9999-9999-9999-999999999994'::uuid
  )$q$,
  'new_doctor'
);

SELECT public._rpc_check_value(
  'created_doctor_role',
  $q$SELECT role FROM public.profiles WHERE id = '99999999-9999-9999-9999-999999999999'$q$,
  'doctor'
);

SELECT public._rpc_check_value(
  'created_doctor_row',
  $q$SELECT count(*) FROM public.doctors WHERE profile_id = '99999999-9999-9999-9999-999999999999'$q$,
  '1'
);

SELECT public._rpc_expect_error(
  'specialty_can_only_have_one_doctor',
  $q$SELECT public.create_doctor_account(
    '9a9a9a9a-9a9a-9a9a-9a9a-9a9a9a9a9a9a'::uuid,
    'Duplicate Doctor',
    '99999999-9999-9999-9999-999999999994'::uuid
  )$q$,
  'CONFLICT'
);

SELECT public._rpc_expect_success(
  'admin_disables_patient',
  $q$SELECT public.disable_account('88888888-8888-8888-8888-888888888888'::uuid)$q$
);

SELECT public._rpc_check_value(
  'disabled_patient_is_inactive',
  $q$SELECT is_active FROM public.profiles WHERE id = '88888888-8888-8888-8888-888888888888'$q$,
  'false'
);

SELECT public._rpc_check_value(
  'disabled_patient_has_disabled_at',
  $q$SELECT disabled_at IS NOT NULL FROM public.profiles WHERE id = '88888888-8888-8888-8888-888888888888'$q$,
  'true'
);

SELECT public._rpc_check_value(
  'disabled_patient_has_disabled_by',
  $q$SELECT disabled_by FROM public.profiles WHERE id = '88888888-8888-8888-8888-888888888888'$q$,
  '77777777-7777-7777-7777-777777777777'
);

SELECT public._rpc_expect_error(
  'cannot_disable_twice',
  $q$SELECT public.disable_account('88888888-8888-8888-8888-888888888888'::uuid)$q$,
  'INVALID_STATE'
);

SELECT public._rpc_expect_error(
  'cannot_disable_patient_with_future_appointment',
  $q$SELECT public.disable_account('11111111-1111-1111-1111-111111111111'::uuid)$q$,
  'INVALID_STATE'
);

SELECT public._rpc_expect_error(
  'cannot_disable_doctor_with_future_appointment',
  $q$SELECT public.disable_account('66666666-6666-6666-6666-666666666666'::uuid)$q$,
  'INVALID_STATE'
);

SELECT public._rpc_expect_error(
  'admin_cannot_disable_self',
  $q$SELECT public.disable_account('77777777-7777-7777-7777-777777777777'::uuid)$q$,
  'INVALID_INPUT'
);

SELECT public._rpc_expect_error(
  'admin_cannot_disable_another_admin',
  $q$SELECT public.disable_account('78787878-7878-7878-7878-787878787878'::uuid)$q$,
  'INVALID_INPUT'
);

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"55555555-5555-5555-5555-555555555555"}', true);
SET LOCAL ROLE authenticated;

SELECT public._rpc_expect_error(
  'doctor_cannot_create_patient',
  $q$SELECT public.create_patient_account(
    '9b9b9b9b-9b9b-9b9b-9b9b-9b9b9b9b9b9b'::uuid,
    'Not Allowed',
    '+201212345680',
    '2000-01-01'::date,
    'male'
  )$q$,
  'FORBIDDEN'
);

SELECT public._rpc_expect_error(
  'doctor_cannot_disable_account',
  $q$SELECT public.disable_account('11111111-1111-1111-1111-111111111111'::uuid)$q$,
  'FORBIDDEN'
);

-- ------------------------------------------------------------
-- Result
-- ------------------------------------------------------------

RESET ROLE;

SELECT public._rpc_check_value(
  'patient_default_preferences_created',
  $q$SELECT count(*) FROM public.notification_preferences
     WHERE user_id = '88888888-8888-8888-8888-888888888888'$q$,
  '2'
);

SELECT public._rpc_check_value(
  'doctor_default_preferences_created',
  $q$SELECT count(*) FROM public.notification_preferences
     WHERE user_id = '99999999-9999-9999-9999-999999999999'$q$,
  '1'
);

SELECT
  count(*) FILTER (WHERE status = 'PASS') AS passed,
  count(*) FILTER (WHERE status = 'FAIL') AS failed,
  count(*) AS total
FROM public._rpc_test_results;

SELECT check_name, actual, expected, status, details
FROM public._rpc_test_results
ORDER BY
  CASE WHEN status = 'FAIL' THEN 0 ELSE 1 END,
  check_name;

ROLLBACK;
