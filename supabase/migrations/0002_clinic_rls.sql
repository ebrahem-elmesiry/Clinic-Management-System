-- ============================================================
-- Clinic Management System
-- Migration 0002: Row Level Security (RLS) ONLY
--
-- Scope of this migration:
--   ENABLE ROW LEVEL SECURITY on all public tables
--   SELECT / UPDATE / INSERT policies that are safe for the client
--   column-level guards for the few client-side updates
--
-- NOT in this migration:
--   triggers / RPC / business-logic functions
--   seed data
--   frontend / auth wiring
--
-- Security model:
--   - anon: public clinic + active specialties only.
--   - authenticated active users: read their own data + the
--     data they are allowed to see by role/ownership.
--   - Admin: read clinic/specialties/patients/doctors/appointments,
--     and read-only medical records (visits/vitals/medicine);
--     update clinic + specialties. No medical write.
--   - Server-only (NO client policy, must use service_role / RPC):
--       create Patient/Doctor/Admin users
--       disable accounts
--       create/cancel/start/complete appointments
--       create visits, write vitals, write/replace medicine
--       create notifications
--       edit patient phone/login identity
--
--   A table with RLS enabled and no matching policy = deny.
--   service_role bypasses RLS by design.
-- ============================================================

-- ------------------------------------------------------------
-- RLS helper predicates
-- These are tiny read-only helpers, not business RPC.
-- SECURITY DEFINER lets them read profiles without triggering
-- the profiles RLS policy recursively.
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.current_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.role
  FROM public.profiles p
  WHERE p.id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT p.is_active FROM public.profiles p WHERE p.id = auth.uid()),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.current_patient_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id
  FROM public.patients p
  WHERE p.profile_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_doctor_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT d.id
  FROM public.doctors d
  WHERE d.profile_id = auth.uid();
$$;

-- ------------------------------------------------------------
-- Enable RLS on every public table
-- ------------------------------------------------------------

ALTER TABLE public.profiles                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patients                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doctors                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.specialties              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinic                   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visits                   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vitals                   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medicine                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------
-- profiles
-- All active users may read display profiles (name/avatar/role).
-- A disabled user may still read their own row (to see status).
-- Only name + avatar_url are client-writable.
-- ------------------------------------------------------------

CREATE POLICY profiles_select_self
ON public.profiles
FOR SELECT
TO authenticated
USING (id = auth.uid());

-- Patients need doctor names; doctors need the names of patients
-- they actually treat. Admin sees all profiles.
CREATE POLICY users_read_doctor_profiles
ON public.profiles
FOR SELECT
TO authenticated
USING (
  public.is_active_user()
  AND EXISTS (
    SELECT 1
    FROM public.doctors d
    WHERE d.profile_id = public.profiles.id
  )
);

CREATE POLICY doctor_reads_assigned_patient_profiles
ON public.profiles
FOR SELECT
TO authenticated
USING (
  public.is_active_user()
  AND public.current_role() = 'doctor'
  AND EXISTS (
    SELECT 1
    FROM public.patients p
    JOIN public.appointments a ON a.patient_id = p.id
    WHERE p.profile_id = public.profiles.id
      AND a.doctor_id = public.current_doctor_id()
  )
);

CREATE POLICY admin_reads_all_profiles
ON public.profiles
FOR SELECT
TO authenticated
USING (
  public.is_active_user()
  AND public.current_role() = 'admin'
);

CREATE POLICY profiles_update_self
ON public.profiles
FOR UPDATE
TO authenticated
USING (id = auth.uid() AND public.is_active_user())
WITH CHECK (id = auth.uid());

-- Clients may not change role / is_active / disabled_* directly.
REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (name, avatar_url) ON public.profiles TO authenticated;

-- ------------------------------------------------------------
-- patients
-- Own row; assigned Doctor; Admin.
-- Inserts (admin creating patients) are server-only.
-- Patient contact/login edits are server-only.
-- ------------------------------------------------------------

CREATE POLICY patients_select_self
ON public.patients
FOR SELECT
TO authenticated
USING (
  public.is_active_user()
  AND profile_id = auth.uid()
);

CREATE POLICY doctor_reads_assigned_patients
ON public.patients
FOR SELECT
TO authenticated
USING (
  public.is_active_user()
  AND public.current_role() = 'doctor'
  AND EXISTS (
    SELECT 1
    FROM public.appointments a
    WHERE a.patient_id = public.patients.id
      AND a.doctor_id = public.current_doctor_id()
  )
);

CREATE POLICY admin_reads_all_patients
ON public.patients
FOR SELECT
TO authenticated
USING (
  public.is_active_user()
  AND public.current_role() = 'admin'
);

-- ------------------------------------------------------------
-- doctors
-- Doctor rows are non-sensitive lookup data (profile + specialty).
-- Inserts / specialty reassignment are Admin-only via server.
-- ------------------------------------------------------------

CREATE POLICY active_users_read_doctors
ON public.doctors
FOR SELECT
TO authenticated
USING (public.is_active_user());

-- ------------------------------------------------------------
-- specialties
-- Public: active specialties only.
-- Authenticated: all specialties (needed for old appointment names).
-- Admin: create / update. No physical delete.
-- ------------------------------------------------------------

CREATE POLICY anon_reads_active_specialties
ON public.specialties
FOR SELECT
TO anon
USING (is_active = true);

CREATE POLICY authenticated_users_read_specialties
ON public.specialties
FOR SELECT
TO authenticated
USING (public.is_active_user());

CREATE POLICY specialties_insert_admin
ON public.specialties
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_active_user()
  AND public.current_role() = 'admin'
);

CREATE POLICY specialties_update_admin
ON public.specialties
FOR UPDATE
TO authenticated
USING (
  public.is_active_user()
  AND public.current_role() = 'admin'
  AND is_active = true
)
WITH CHECK (
  public.is_active_user()
  AND public.current_role() = 'admin' 
  AND is_active = true
);

-- ------------------------------------------------------------
-- clinic
-- Public read. Admin update only. No client insert/delete.
-- The single clinic row is created manually (bootstrap).
-- ------------------------------------------------------------

CREATE POLICY clinic_select_public
ON public.clinic
FOR SELECT
TO anon, authenticated
USING (true);

CREATE POLICY clinic_update_admin
ON public.clinic
FOR UPDATE
TO authenticated
USING (
  public.is_active_user()
  AND public.current_role() = 'admin'
)
WITH CHECK (
  public.is_active_user()
  AND public.current_role() = 'admin'
);

-- ------------------------------------------------------------
-- appointments
-- Read-only for clients:
--   Patient: own appointments.
--   Doctor : appointments assigned to them.
--   Admin  : all.
-- Create / cancel / start / complete are server-only.
-- No physical delete policy.
-- ------------------------------------------------------------

CREATE POLICY patient_reads_own_appointments
ON public.appointments
FOR SELECT
TO authenticated
USING (
  public.is_active_user()
  AND public.current_role() = 'patient'
  AND patient_id = public.current_patient_id()
);

CREATE POLICY doctor_reads_assigned_appointments
ON public.appointments
FOR SELECT
TO authenticated
USING (
  public.is_active_user()
  AND public.current_role() = 'doctor'
  AND doctor_id = public.current_doctor_id()
);

CREATE POLICY admin_reads_all_appointments
ON public.appointments
FOR SELECT
TO authenticated
USING (
  public.is_active_user()
  AND public.current_role() = 'admin'
);

-- ------------------------------------------------------------
-- visits
-- Read-only for clients:
--   Patient: visits of own appointments.
--   Doctor : visits of own appointments.
--   Admin  : all visits (read-only).
-- Create / edit are server-only.
-- ------------------------------------------------------------

CREATE POLICY patient_reads_own_visits
ON public.visits
FOR SELECT
TO authenticated
USING (
  public.is_active_user()
  AND public.current_role() = 'patient'
  AND EXISTS (
    SELECT 1
    FROM public.appointments a
    WHERE a.id = public.visits.appointment_id
      AND a.patient_id = public.current_patient_id()
  )
);

CREATE POLICY doctor_reads_assigned_visits
ON public.visits
FOR SELECT
TO authenticated
USING (
  public.is_active_user()
  AND public.current_role() = 'doctor'
  AND EXISTS (
    SELECT 1
    FROM public.appointments a
    WHERE a.id = public.visits.appointment_id
      AND a.doctor_id = public.current_doctor_id()
  )
);

CREATE POLICY admin_reads_all_visits
ON public.visits
FOR SELECT
TO authenticated
USING (
  public.is_active_user()
  AND public.current_role() = 'admin'
);

-- ------------------------------------------------------------
-- vitals
-- Same read rules as visits. Admin: read-only all.
-- Write is server-only (Doctor completes the visit).
-- ------------------------------------------------------------

CREATE POLICY patient_reads_own_vitals
ON public.vitals
FOR SELECT
TO authenticated
USING (
  public.is_active_user()
  AND public.current_role() = 'patient'
  AND EXISTS (
    SELECT 1
    FROM public.visits v
    JOIN public.appointments a ON a.id = v.appointment_id
    WHERE v.id = public.vitals.visit_id
      AND a.patient_id = public.current_patient_id()
  )
);

CREATE POLICY doctor_reads_assigned_vitals
ON public.vitals
FOR SELECT
TO authenticated
USING (
  public.is_active_user()
  AND public.current_role() = 'doctor'
  AND EXISTS (
    SELECT 1
    FROM public.visits v
    JOIN public.appointments a ON a.id = v.appointment_id
    WHERE v.id = public.vitals.visit_id
      AND a.doctor_id = public.current_doctor_id()
  )
);

CREATE POLICY admin_reads_all_vitals
ON public.vitals
FOR SELECT
TO authenticated
USING (
  public.is_active_user()
  AND public.current_role() = 'admin'
);

-- ------------------------------------------------------------
-- medicine
-- Patient reads own active medicine only. Doctor reads medicine for
-- assigned visits. Admin reads all versions (including inactive).
-- Create / edit / disable (versioned replacement) is server-only.
-- ------------------------------------------------------------

CREATE POLICY patient_reads_own_active_medicine
ON public.medicine
FOR SELECT
TO authenticated
USING (
  public.is_active_user()
  AND public.current_role() = 'patient'
  AND is_active = true
  AND EXISTS (
    SELECT 1
    FROM public.visits v
    JOIN public.appointments a ON a.id = v.appointment_id
    WHERE v.id = public.medicine.visit_id
      AND a.patient_id = public.current_patient_id()
  )
);

CREATE POLICY doctor_reads_assigned_medicine
ON public.medicine
FOR SELECT
TO authenticated
USING (
  public.is_active_user()
  AND public.current_role() = 'doctor'
  AND EXISTS (
    SELECT 1
    FROM public.visits v
    JOIN public.appointments a ON a.id = v.appointment_id
    WHERE v.id = public.medicine.visit_id
      AND a.doctor_id = public.current_doctor_id()
  )
);

CREATE POLICY admin_reads_all_medicine
ON public.medicine
FOR SELECT
TO authenticated
USING (
  public.is_active_user()
  AND public.current_role() = 'admin'
);

-- ------------------------------------------------------------
-- notifications
-- Recipient reads own. Recipient may mark own as read only.
-- Creation is server-only.
-- ------------------------------------------------------------

CREATE POLICY notifications_select_own
ON public.notifications
FOR SELECT
TO authenticated
USING (
  public.is_active_user()
  AND profile_id = auth.uid()
);

CREATE POLICY notifications_update_own_read
ON public.notifications
FOR UPDATE
TO authenticated
USING (
  public.is_active_user()
  AND profile_id = auth.uid()
)
WITH CHECK (profile_id = auth.uid());

-- Clients may only toggle is_read, not message / type / recipient.
REVOKE UPDATE ON public.notifications FROM authenticated;
GRANT UPDATE (is_read) ON public.notifications TO authenticated;

-- ------------------------------------------------------------
-- notification_preferences
-- Missing row means enabled.
-- Server creates default rows. Users only read / update their own.
-- ------------------------------------------------------------

CREATE POLICY notification_preferences_select_own
ON public.notification_preferences
FOR SELECT
TO authenticated
USING (
  public.is_active_user()
  AND user_id = auth.uid()
);

CREATE POLICY notification_preferences_update_own
ON public.notification_preferences
FOR UPDATE
TO authenticated
USING (
  public.is_active_user()
  AND user_id = auth.uid()
)
WITH CHECK (user_id = auth.uid());

-- Clients may only toggle enabled, not the user or the category key.
REVOKE UPDATE ON public.notification_preferences FROM authenticated;
GRANT UPDATE (enabled) ON public.notification_preferences TO authenticated;
