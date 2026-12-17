# Database tests

Two test suites:

| File | What it tests | Migration |
|---|---|---|
| `0002_rls_test.sql` | Row Level Security reads/writes per role | `0002_clinic_rls.sql` |
| `0003_rpc_test.sql` | Trusted RPC business rules + permissions | `0003_clinic_rpc.sql` |

Both run inside `BEGIN ... ROLLBACK`, so no test data is saved.

The result is a table:

```text
check_name | actual | expected | status
```

`status = PASS` means the test passed.
`status = FAIL` means the test failed.

---

## 1. RLS test (migration 0002)

Run from the project terminal:

```powershell
npx supabase start
npx supabase db reset
powershell -ExecutionPolicy Bypass -File .\supabase\tests\run-0002-rls-test.ps1
```

Or double-click:

```text
supabase/tests/run-0002-rls-test.cmd
```

Output file:

```text
supabase/tests/0002_rls_test_output.txt
```

What it checks:

- Patient / Doctor / another Doctor / Admin / inactive Patient / anonymous.
- Allowed reads and blocked writes.
- Active-medicine filter for patients; Admin read-only access to visits, vitals, and all medicine versions (including inactive).
- No client insert on clinic (bootstrap is manual).
- Policy names and policy count.
- No test data is persisted.

---

## 2. RPC test (migration 0003)

Run:

```powershell
npx supabase db reset
powershell -ExecutionPolicy Bypass -File .\supabase\tests\run-0003-rpc-test.ps1
```

Or double-click:

```text
supabase/tests/run-0003-rpc-test.cmd
```

Output file:

```text
supabase/tests/0003_rpc_test_output.txt
```

What it checks:

- RPC functions exist and are `SECURITY DEFINER`.
- `authenticated` can execute the public RPCs.
- `anon` cannot execute the public RPCs.
- Internal helpers are not executable by clients.
- Patient creates an appointment with price/end-time snapshots.
- Doctor and patient double-booking is blocked.
- Buffer time between doctor appointments is enforced.
- Past dates, inactive/unknown specialty, and doctor derived from specialty are checked.
- Patient / Doctor / Admin cancellation rules: role-specific states and forced/limited reasons; in-progress cancellation; canceller excluded from notifications.
- Doctor starts only inside `[scheduled_start, scheduled_end)` and completes a visit.
- Visit + vitals + medicine + follow-up are created in one transaction.
- Follow-up reuses booking rules, rejects same-day date, keeps price and parent appointment; notification recipients are Patient + Admin only.
- Medicine replacement disables the old version and keeps history.
- Medicine disable works and cannot be repeated.
- Notification preferences are respected.
- Admin creates Patient/Doctor profiles with default notification preferences.
- Patient self-registration (`auth.uid() = p_profile_id`) with matching phone; profile cannot be created for another user or without a session.
- Duplicate phone / duplicate specialty are blocked.
- Admin cancellation requires `PATIENT_NO_SHOW` or `DOCTOR_NO_SHOW`.
- Account disable rules (future confirmed appointments, any in-progress appointment, self, admins, roles).
- Inactive user cannot create an appointment.

Expected last result:

```text
passed | failed | total
-------+--------+-------
   116 |      0 |   116
```

---

## 3. Performance check (EXPLAIN ANALYZE)

Run:

```powershell
powershell -ExecutionPolicy Bypass -File .\supabase\tests\run-0003-rpc-explain.ps1
```

Output file:

```text
supabase/tests/0003_rpc_explain_output.txt
```

It creates 2400 temporary appointments, measures the doctor and patient
conflict queries, then rolls back.

Look for:

```text
Index Scan using appointments_doctor_start_noncancelled_idx
Execution Time: < 1 ms
```

---

## Running SQL in Supabase Studio

1. Open `http://127.0.0.1:54323`
2. Go to **SQL Editor**
3. Paste the contents of a test file
4. Click **Run**
5. Scroll to the last result table

If Studio warns about RLS on `_rls_test_results` or `_rpc_test_results`,
choose **Run without RLS**. These are temporary test tables and they are
removed by the final `ROLLBACK`.

---

## Important notes

- `postgres` bypasses RLS. The tests switch roles explicitly:

```sql
SELECT set_config('request.jwt.claims', '{"sub":"PROFILE-UUID"}', true);
SET LOCAL ROLE authenticated;
```

- `sub` is the `profiles.id` of the simulated user.
- `SET LOCAL ROLE authenticated` simulates a logged-in user.
- `SET LOCAL ROLE anon` simulates a visitor who is not logged in.
- The RPC functions themselves check login, role, `is_active`, and ownership.
  The test also verifies that `anon` cannot execute them.
- Everything runs between `BEGIN` and `ROLLBACK`.

## After editing a migration

```powershell
npx supabase db reset
powershell -ExecutionPolicy Bypass -File .\supabase\tests\run-0002-rls-test.ps1
powershell -ExecutionPolicy Bypass -File .\supabase\tests\run-0003-rpc-test.ps1
```
