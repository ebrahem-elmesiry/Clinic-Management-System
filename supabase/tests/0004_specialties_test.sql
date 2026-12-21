-- Run against the local seeded database. All changes are rolled back.
\set ON_ERROR_STOP on
BEGIN;

CREATE TEMP TABLE specialty_results (name text, passed boolean, details text);
GRANT SELECT, INSERT ON specialty_results TO authenticated, anon;

CREATE FUNCTION pg_temp.check_value(label text, expression text, expected text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE actual text;
BEGIN
  IF expression LIKE 'WITH %' THEN
    EXECUTE expression INTO actual;
  ELSE
    EXECUTE 'SELECT (' || expression || ')::text' INTO actual;
  END IF;
  INSERT INTO specialty_results VALUES (label, actual IS NOT DISTINCT FROM expected, actual);
END;
$$;

CREATE FUNCTION pg_temp.check_error(label text, statement text, expected text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE statement;
  INSERT INTO specialty_results VALUES (label, false, 'Operation unexpectedly succeeded');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO specialty_results VALUES (label, SQLERRM LIKE expected || '%', SQLERRM);
END;
$$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
INSERT INTO specialties(id,name,consultation_price,follow_up_price)
VALUES ('ee000000-0000-4000-8000-000000000001','E2 Transaction Specialty',100,50);
SELECT pg_temp.check_value('admin creates specialty', '(SELECT count(*) FROM specialties WHERE id=''ee000000-0000-4000-8000-000000000001'')', '1');
UPDATE specialties SET consultation_price=120,follow_up_price=60 WHERE id='ee000000-0000-4000-8000-000000000001';
SELECT pg_temp.check_value('admin updates both prices', '(SELECT consultation_price=120 AND follow_up_price=60 FROM specialties WHERE id=''ee000000-0000-4000-8000-000000000001'')', 'true');
SELECT pg_temp.check_error('duplicate names rejected', 'INSERT INTO specialties(name,consultation_price,follow_up_price) VALUES ('' e2 transaction specialty '',100,50)', 'duplicate key');
SELECT pg_temp.check_error('blank names rejected', 'INSERT INTO specialties(name,consultation_price,follow_up_price) VALUES ('' '',100,50)', 'new row for relation');
SELECT pg_temp.check_error('low consultation price rejected', 'INSERT INTO specialties(name,consultation_price,follow_up_price) VALUES (''E2 Low Price'',9,50)', 'new row for relation');
SELECT pg_temp.check_error('low follow-up price rejected', 'INSERT INTO specialties(name,consultation_price,follow_up_price) VALUES (''E2 Low Followup'',100,9)', 'new row for relation');
SELECT pg_temp.check_error('direct disable rejected by RLS', 'UPDATE specialties SET is_active=false WHERE id=''ee000000-0000-4000-8000-000000000001''', 'new row violates row-level security');
SELECT pg_temp.check_error('active doctor blocks disable', 'SELECT disable_specialty(''44444444-4444-4444-4444-444444444444'')', 'INVALID_STATE|This specialty has an active doctor');
SELECT pg_temp.check_error('missing specialty rejected', 'SELECT disable_specialty(''ee000000-0000-4000-8000-000000000099'')', 'NOT_FOUND|');
SELECT disable_specialty('ee000000-0000-4000-8000-000000000001');
SELECT pg_temp.check_value('unassigned specialty disabled and retained', '(SELECT NOT is_active FROM specialties WHERE id=''ee000000-0000-4000-8000-000000000001'')', 'true');
SELECT pg_temp.check_error('repeat disable rejected', 'SELECT disable_specialty(''ee000000-0000-4000-8000-000000000001'')', 'INVALID_STATE|This specialty is already disabled');
SELECT pg_temp.check_value('disabled specialty update affects zero rows', 'WITH changed AS (UPDATE specialties SET name=''Changed'' WHERE id=''ee000000-0000-4000-8000-000000000001'' RETURNING id) SELECT count(*) FROM changed', '0');
SELECT pg_temp.check_value('disabled specialty cannot reactivate', 'WITH changed AS (UPDATE specialties SET is_active=true WHERE id=''ee000000-0000-4000-8000-000000000001'' RETURNING id) SELECT count(*) FROM changed', '0');

SELECT set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
SELECT pg_temp.check_error('patient cannot create specialty', 'INSERT INTO specialties(name,consultation_price,follow_up_price) VALUES (''E2 Patient'',100,50)', 'new row violates row-level security');
SELECT pg_temp.check_error('patient cannot disable specialty', 'SELECT disable_specialty(''44444444-4444-4444-4444-444444444444'')', 'FORBIDDEN|');
SELECT pg_temp.check_value('patient update affects zero rows', 'WITH changed AS (UPDATE specialties SET consultation_price=123 WHERE id=''44444444-4444-4444-4444-444444444444'' RETURNING id) SELECT count(*) FROM changed', '0');
SELECT set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
SELECT pg_temp.check_error('doctor cannot disable specialty', 'SELECT disable_specialty(''44444444-4444-4444-4444-444444444444'')', 'FORBIDDEN|');

RESET ROLE;
UPDATE profiles SET is_active=false WHERE id='22222222-2222-2222-2222-222222222222';
INSERT INTO appointments(id,patient_id,doctor_id,specialty_id,date,start_time,end_time,type,status,appointment_price)
VALUES ('ee000000-0000-4000-8000-000000000002','66666666-6666-6666-6666-666666666666','77777777-7777-7777-7777-777777777777','44444444-4444-4444-4444-444444444444',CURRENT_DATE+30,'10:00','10:30','regular','confirmed',100);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
SELECT pg_temp.check_error('upcoming appointment blocks disable', 'SELECT disable_specialty(''44444444-4444-4444-4444-444444444444'')', 'INVALID_STATE|This specialty has upcoming appointments');
RESET ROLE;
UPDATE appointments SET status='in_progress',date=CURRENT_DATE-1 WHERE id='ee000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
SELECT pg_temp.check_error('in-progress appointment blocks disable', 'SELECT disable_specialty(''44444444-4444-4444-4444-444444444444'')', 'INVALID_STATE|This specialty has upcoming appointments');
RESET ROLE;
UPDATE appointments SET status='completed' WHERE id='ee000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
SELECT disable_specialty('44444444-4444-4444-4444-444444444444');
SELECT pg_temp.check_value('inactive doctor and completed appointment allow disable', '(SELECT NOT is_active FROM specialties WHERE id=''44444444-4444-4444-4444-444444444444'')', 'true');
RESET ROLE;
UPDATE profiles SET is_active=false WHERE id='11111111-1111-1111-1111-111111111111';
SET LOCAL ROLE authenticated;
SELECT pg_temp.check_error('inactive admin cannot disable', 'SELECT disable_specialty(''44444444-4444-4444-4444-444444444444'')', 'ACCOUNT_DISABLED|');
RESET ROLE;
SET LOCAL ROLE anon;
SELECT pg_temp.check_error('anonymous cannot execute disable RPC', 'SELECT disable_specialty(''44444444-4444-4444-4444-444444444444'')', 'permission denied');
RESET ROLE;

TABLE specialty_results;
SELECT count(*) AS total, count(*) FILTER (WHERE passed) AS passed, count(*) FILTER (WHERE NOT passed) AS failed FROM specialty_results;
DO $$ BEGIN
  IF EXISTS (SELECT FROM specialty_results WHERE NOT passed) THEN
    RAISE EXCEPTION 'Specialty tests failed';
  END IF;
END $$;
ROLLBACK;
