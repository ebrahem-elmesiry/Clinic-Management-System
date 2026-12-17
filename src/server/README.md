# Server layer (stage C)

Sensitive writes are not called from the browser. They go through this
server layer, then through trusted RPC functions in the database.

```text
Browser
  -> Server Action (added in stages E-J)
  -> src/server/auth.ts       check user + role + is_active
  -> src/server/operations/*  validate input, call RPC / Auth admin
  -> public RPC in 0003       re-check role + ownership + business rules
  -> PostgreSQL transaction
```

## Files

| File | Role |
|---|---|
| `supabase-session.ts` | publishable key + cookies, RLS applies |
| `supabase-admin.ts` | service_role, server only, Auth admin only |
| `auth.ts` | `requireActor(roles)` + `getSessionActor()` |
| `validation.ts` | Zod input schemas |
| `errors.ts` | `AppError` + RPC error mapping |
| `operations/accounts.ts` | create Patient/Doctor, disable account |
| `operations/appointments.ts` | create/cancel/start/complete visit |
| `operations/medicine.ts` | replace/disable medicine |

## Why two clients?

- **Session client** keeps `auth.uid()` and RLS.
  Used for RPC calls, so the database can verify who is asking.
- **Admin client** uses `SUPABASE_SERVICE_ROLE_KEY`.
  Used only for Supabase Auth admin calls (`createUser`, `deleteUser`).
  It never reaches the browser.

## Environment variables

`.env.local` (server-only variables are not `NEXT_PUBLIC_*`):

```text
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
```

Never rename `SUPABASE_SERVICE_ROLE_KEY` to `NEXT_PUBLIC_*`.

## Add a new operation

1. Add validation schema in `validation.ts`.
2. Add SQL function in a new migration with:
   - `_require_actor(...)`
   - ownership / state checks
   - `REVOKE ALL ... FROM PUBLIC, anon, authenticated`
   - `GRANT EXECUTE ... TO authenticated` (or no grant for internal helpers)
3. Add a thin operation in `operations/`.
4. Call it from a Server Action next to the page that needs it.
