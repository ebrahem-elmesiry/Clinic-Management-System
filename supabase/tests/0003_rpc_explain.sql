-- ============================================================
-- EXPLAIN ANALYZE for the appointment availability query
--
-- Creates temporary data inside a transaction, measures the
-- doctor conflict check, then rolls everything back.
--
-- Look for:
--   Index Scan using appointments_doctor_date_idx
--   Execution Time: a few milliseconds
-- ============================================================

BEGIN;

INSERT INTO auth.users (id) VALUES
  ('11111111-1111-1111-1111-111111111111'),
  ('55555555-5555-5555-5555-555555555555')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, name, role, is_active) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Perf Patient', 'patient', true),
  ('55555555-5555-5555-5555-555555555555', 'Perf Doctor', 'doctor', true);

INSERT INTO public.patients (id, profile_id, phone, date_of_birth, gender) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   '11111111-1111-1111-1111-111111111111',
   '+201012345678', '1990-01-01', 'male');

INSERT INTO public.specialties (id, name, consultation_price, follow_up_price, is_active) VALUES
  ('99999999-9999-9999-9999-999999999991', 'Perf Specialty', 100, 50, true);

INSERT INTO public.doctors (id, profile_id, specialty_id) VALUES
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
   '55555555-5555-5555-5555-555555555555',
   '99999999-9999-9999-9999-999999999991');

-- 100 days x 24 slots = 2400 appointments.
INSERT INTO public.appointments (
  patient_id,
  doctor_id,
  specialty_id,
  date,
  start_time,
  end_time,
  type,
  status,
  appointment_price
)
SELECT
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid,
  'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'::uuid,
  '99999999-9999-9999-9999-999999999991'::uuid,
  (current_date - 30 + day_offset)::date,
  (time '09:00' + slot_offset * interval '30 minutes')::time,
  (time '09:00' + slot_offset * interval '30 minutes' + interval '30 minutes')::time,
  'regular',
  'confirmed',
  100
FROM generate_series(0, 99) AS day_offset
CROSS JOIN generate_series(0, 23) AS slot_offset;

ANALYZE public.appointments;

EXPLAIN (ANALYZE, BUFFERS, TIMING)
SELECT 1
FROM public.appointments a
WHERE a.doctor_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'::uuid
  AND a.date = (current_date + 30)::date
  AND a.status <> 'cancelled'
  AND ((current_date + 30)::date + '10:45'::time)
      < ((a.date + a.end_time) + interval '10 minutes')
  AND ((current_date + 30)::date + '10:45'::time + interval '30 minutes' + interval '10 minutes')
      > (a.date + a.start_time);

EXPLAIN (ANALYZE, BUFFERS, TIMING)
SELECT 1
FROM public.appointments a
WHERE a.patient_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid
  AND a.date = (current_date + 30)::date
  AND a.status <> 'cancelled'
  AND ((current_date + 30)::date + '10:45'::time)
      < (a.date + a.end_time)
  AND ((current_date + 30)::date + '10:45'::time + interval '30 minutes')
      > (a.date + a.start_time);

ROLLBACK;
