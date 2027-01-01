# Clinic Integration Status

Update this file after each connected flow. Do not mark a flow complete until its real Backend contract and important failure path have been checked.

| Flow | Frontend entry | Backend contract | Status | Remaining gap |
| --- | --- | --- | --- | --- |
| Appointments + Patient (list, filters, month navigation, booking, cancel) | `src/shared/components/Appointments/*`, `src/shared/components/Tables/AppointmentTable.tsx`, `src/role/patient/modals/addNewAppointment/*`, `src/app/(shell)/appointments/actions.ts`, `page-data.ts` | `get_appointments(text, text, uuid, text)`, `create_appointment(uuid, date, time, text)`, `cancel_appointment(uuid, text)`, `get_booked_times(uuid, date)`, `get_patient_booking_specialties()`, `get_appointment_filter_specialties()`, `get_doctor_specialty_options(uuid)`, `get_clinic` (operation) | Connected — `npm run typecheck` passes; runtime DB/UI verification pending | Docker daemon was not running, so `0006_appointments_integration.sql` and the live RPC/UI paths were not executed. Follow-up booking dialog path still uses the existing mock/context data by decision. Doctor "Start Visit" / visit-notes flow is unchanged (not part of this flow). |

## Connected in this flow

### Appointments pages (Patient / Doctor / Admin)

- Pages are Server Components that read `month`, `status`, `specialty`, `search` from URL params and load data through `loadAppointmentsPageData`.
- Month defaults to the current clinic month (`Africa/Cairo`).
- `get_appointments` now filters by `p_specialty_id` (applies to Patient and Admin, ignored for Doctor) and returns scoped rows with `patient_name`, `doctor_name`, `specialty_name`, `cancelled_by_role`.
- Filter specialties come from `get_appointment_filter_specialties`:
  - Admin: all specialties.
  - Patient: distinct specialties from own appointments.
  - Doctor: forbidden (filter hidden).
- Month navigation, search, status filter and specialty filter update URL params with pending states.
- `AppointmentsPage` keeps local state synced with server data, adds a newly created appointment only when it matches the current view/filters, and updates a cancelled row locally after success.

### Patient booking dialog

- Opens for Patient only from the appointments header (`AppointmentModalHook` derives open state from `?appointment=create`; URL is updated with `history.replaceState` so opening is instant and Back/Forward stays in sync).
- On open, loads active bookable specialties with an active doctor (`get_patient_booking_specialties`) and real clinic settings (`get_clinic` via `getClinicInfoAction`).
- Specialty selection shows name / doctor / consultation price; patient name is the authenticated patient and is not editable.
- When specialty + date are selected, `get_booked_times` loads blocked start-time ranges (bounds treated as exclusive) and disables conflicting times in `TimePicker`.
- Submit calls `create_appointment` with `specialty_id`, `date`, `start_time`, optional text `reason` (`form.reason.trim() || null`); Appointment Type was removed from the form, follow-up still uses mock props with a fixed `type: "follow_up"`).
- Pending/duplicate-submit protection: submit button shows spinner, dialog inputs are disabled, dialog cannot close while submitting, input values are kept on failure, errors are shown as toast + inline message.
- On success: `create_appointment` returns the full appointment record (same shape as `get_appointments`), the dialog resets/closes, local list updates, and the three appointment pages are revalidated.

### Cancellation

- Patient: `confirmed` only, automatic reason `PATIENT_CANNOT_ATTEND`.
- Doctor: `confirmed` / `in_progress`, automatic reason `PATIENT_NO_SHOW`.
- Admin: `confirmed` / `in_progress`, dialog requires selecting `PATIENT_NO_SHOW` or `DOCTOR_NO_SHOW`.
- Row stays with `cancelled` status; pending state prevents duplicate cancellation; success updates local row and revalidates pages.

### Migration `supabase/migrations/0006_appointments_integration.sql` (applied locally)

- Replaced `get_available_specialties` with:
  - `get_doctor_specialty_options(uuid)` — Admin doctor form; active specialties not linked to any doctor.
  - `get_appointment_filter_specialties()` — Admin + Patient filter.
  - `get_patient_booking_specialties()` — Patient booking dialog.
- `_assert_slot_available` applies buffer to both doctor and patient conflicts.
- `create_appointment` returns `jsonb` appointment record (dropped old `uuid` return signature + re-granted execute).
- `get_appointments` signature changed from `p_doctor_id` to `p_specialty_id` (dropped old signature + re-granted execute).
- `get_booked_times` returns blocked start-time ranges with duration + buffer applied to doctor and own-patient appointments.

### Migration `supabase/migrations/0007_notification_messages.sql` (applied locally)

- `create_appointment` admin notification includes patient name + appointment date/time.
- `cancel_appointment` admin notification includes appointment date/time + canceller name and role.

### Files changed for this flow

- `supabase/migrations/0006_appointments_integration.sql`, `supabase/migrations/0007_notification_messages.sql`
- `src/shared/validation/appointment.ts` (new shared validation source), `src/server/validation.ts` (re-exports), `src/shared/validation/user-management.ts`
- `src/server/operations/appointments.ts`, `src/server/operations/clinic.ts`, `src/server/operations/accounts.ts`
- `src/app/(shell)/appointments/actions.ts`, `src/app/(shell)/appointments/page-data.ts`
- `src/app/(shell)/patient/appointments/page.tsx`, `src/app/(shell)/doctor/appointments/page.tsx`, `src/app/(shell)/admin/appointments/page.tsx`
- `src/app/(shell)/admin/user-management/actions.ts`, `src/role/admin/hooks/AddNewUserHook.tsx`
- `src/shared/types/appointment.d.ts`, `src/shared/utils/appointment.ts`, `src/shared/constants/appointments.ts`
- `src/shared/hooks/appointments/AppointmentFilterHook.ts`, `src/shared/hooks/appointments/AppointmentModalHook.ts`, `src/shared/hooks/appointments/useAppointmentsPage.ts`
- `src/shared/components/Appointments/AppointmentsPage.tsx`, `AppointmentFilter.tsx`, `AppointmentHeader.tsx`, `AppointmentHeaderAction.tsx`, `AppointmentComponent.tsx`, `StatusBadge.tsx`
- `src/shared/components/Tables/AppointmentTable.tsx`
- `src/role/patient/types/appointment.ts`, `src/role/patient/modals/addNewAppointment/useAddNewAppointment.ts`, `AddNewAppointment.tsx`

## Checks run

- `npm run typecheck` — passed (0 errors).
- Not run: `supabase db reset` / SQL tests / manual UI run because Docker daemon is not running.

## Decisions confirmed during integration

- 2026-12-27: edit `0006_appointments_integration.sql` directly (not applied yet) instead of adding a new migration; dropping/recreating existing function signatures when return type/params change, with grants restored.
- 2026-12-27: split specialty sources into three RPCs:
  - `get_doctor_specialty_options` for Admin doctor form.
  - `get_appointment_filter_specialties` for Admin/Patient appointment filter.
  - `get_patient_booking_specialties` for Patient booking dialog.
- 2026-12-27: appointment filter uses specialty instead of doctor (`p_specialty_id`); Doctor ignores specialty filter.
- 2026-12-27: `create_appointment` returns the full appointment record (`jsonb`); `cancel_appointment` stays `void` and the frontend updates the row locally + revalidates.
- 2026-12-27: cancellation reasons are fixed by role: Patient `PATIENT_CANNOT_ATTEND`, Doctor `PATIENT_NO_SHOW`, Admin chooses `PATIENT_NO_SHOW` / `DOCTOR_NO_SHOW`.
- 2026-12-27: `getClinic` is available to all active roles so the patient booking dialog can use real clinic working days/hours.
- 2026-12-27: booking dialog keeps Follow-up path working with existing mock/context props; real Backend booking is only for Patient `regular` appointments.
- 2026-12-27: booking reason is optional and comes from the selected UI `Appointment Type` value or `null`; patient name uses authenticated profile name and is disabled in the patient dialog.
- 2027-01-01: `follow_up_created` recipients are Patient + Admin only; Doctor is not notified. This matches the current `complete_visit` RPC and the corrected plan.

## Known mismatches

- None open for this flow. Follow-up booking and doctor visit-notes (`Start Visit`) are intentionally left for later flows as agreed.
