# AGENTS.md — Clinic Frontend/Backend Integration

## Current phase

Schema, RLS, and the main RPCs are already done. The frontend is already built. Current work is connecting the existing frontend to the existing Backend correctly, with only the minimum frontend changes required by each contract.

Occasional small RPC changes are allowed when integration proves one is necessary, but Backend redesign is not the current task.

## Plan is the boundary

- Before integration work, read `docs/clinic-plan.md` when present and `docs/integration-status.md`.
- Follow Ebrahem's plan exactly. Do not invent features, roles, states, fields, permissions, notifications, or workflows.
- If code, RPC behavior, and plan disagree, stop and report the exact mismatch with options. Do not silently choose a side.
- If a needed decision is unresolved in the plan, ask Ebrahem before implementing that part.
- After completing a flow, update `docs/integration-status.md` with what was connected, files changed, checks run, and remaining gaps.

## Skill routing

- Default skill: `clinic-contract-integration`.
- Load `supabase` only for Supabase Auth, SSR/client behavior, Storage, or current Supabase API questions.
- Load `clinic-backend-design` only when Ebrahem explicitly asks for a new/changed RPC or Backend rule.
- Load `clinic-verification` only for explicit final review.
- Load at most two skills in one task and state which ones you loaded.
- Do not use PostgreSQL optimization, React performance, or shadcn component skills in this phase.

## Integration method

For each flow, trace before editing:

```text
page/component -> form/validation -> hook/service/Server Action
-> RPC input and derived fields -> RPC result/errors
-> mapping/cache -> UI states and role/state visibility
```

- Read actual callers, types, mock data, validations, operations, RPC definitions, and return shapes before proposing changes.
- Name affected files and why before complex edits.
- Prefer changing the mapping/service layer over changing many components.
- Preserve screen design, component structure, styling, naming, and existing UI shapes when safe mapping can preserve them.
- Remove mock/local data only for the flow being connected and only after its real contract is verified.
- Never trust or send client-derived identity, role, type, status, price, end time, parent, duration, or cancellation fields.
- Preserve form inputs after failure, prevent duplicate submits, map errors to clear Arabic messages, and invalidate only affected React Query data.
- UI hiding is not security; RLS/RPC remains the authority.

## Working agreement

- Ebrahem is a Strong Junior Frontend developer learning Backend. Reply in Egyptian Arabic, keep programming terms in English, lead with the direct answer, and avoid repetition.
- For complex integration, show the contract map and missing cases first, agree the change, then implement in small stages.
- For simple direct requests, implement directly without over-planning.
- Do not redesign, refactor unrelated code, optimize performance, or add components unless explicitly asked.
- Never ask for, print, commit, or expose secrets or service-role keys.

## Clinic invariants

- Single clinic; fixed roles `admin`, `doctor`, `patient`; each specialty has at most one doctor.
- Patient uses Egyptian phone + password. Doctor/Admin use email + password.
- Patient creates only own `regular` appointments. Doctor creates at most one `follow_up` inside `completeVisit`. Admin creates no appointments and has no medical write access.
- Saved appointments are snapshots. `completeVisit` is atomic. Medicine history is preserved and Patient sees active medicine only.
- Identity chains: `auth.uid()` -> `profiles.id` -> `patients.id` or `doctors.id`.

## Verification

Run only relevant checks. Test success and important failure paths for affected roles/states when possible. Report exactly what passed and what remains unverified.
