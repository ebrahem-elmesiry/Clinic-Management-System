-- ============================================================
-- Clinic Management System
-- Migration 0001: schema + CHECK + FK + UNIQUE
--
-- Scope of this migration:
--   tables, columns, types, defaults, CHECK constraints,
--   foreign keys, unique indexes and lookup indexes.
--
-- NOT in this migration:
--   RLS policies (migration 0002)
--   triggers / RPC / server functions
--   seed data
-- ============================================================

-- ------------------------------------------------------------
-- profiles
-- One row per auth user. Role is fixed to patient/doctor/admin.
-- Account disabling is logical only: no physical delete.
-- ------------------------------------------------------------

CREATE TABLE profiles (
  id uuid PRIMARY KEY
    REFERENCES auth.users(id) ON DELETE RESTRICT,
  name text NOT NULL,
  avatar_url text NULL,
  role text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  disabled_at timestamptz NULL,
  disabled_by uuid NULL
    REFERENCES profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT profiles_name_not_empty
    CHECK (length(trim(name)) > 0),
  CONSTRAINT profiles_role_allowed
    CHECK (role IN ('patient', 'doctor', 'admin'))
);

-- ------------------------------------------------------------
-- patients
-- Patient login is phone + password. Phone is stored in
-- international Egyptian mobile format: +20(10|11|12|15)XXXXXXX
-- ------------------------------------------------------------

CREATE TABLE patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL
    REFERENCES profiles(id) ON DELETE RESTRICT,
  phone text NOT NULL,
  date_of_birth date NOT NULL,
  gender text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT patients_profile_id_unique UNIQUE (profile_id),
  CONSTRAINT patients_phone_unique UNIQUE (phone),
  CONSTRAINT patients_phone_egyptian_mobile
    CHECK (phone ~ '^\+20(10|11|12|15)[0-9]{8}$'),
  CONSTRAINT patients_gender_allowed
    CHECK (gender IN ('male', 'female'))
);

-- ------------------------------------------------------------
-- specialties
-- Prices are integer EGP amounts, minimum 10.
-- is_active disables a specialty logically; no physical delete.
-- ------------------------------------------------------------

CREATE TABLE specialties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  consultation_price integer NOT NULL,
  follow_up_price integer NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT specialties_name_not_empty
    CHECK (length(trim(name)) > 0),
  CONSTRAINT specialties_consultation_price_min
    CHECK (consultation_price >= 10),
  CONSTRAINT specialties_follow_up_price_min
    CHECK (follow_up_price >= 10)
);

-- Case-insensitive + trimmed unique specialty name.
CREATE UNIQUE INDEX specialties_name_unique_idx
ON specialties (lower(trim(name)));

-- ------------------------------------------------------------
-- doctors
-- One doctor profile has one specialty.
-- Only one doctor may be assigned to each specialty.
-- ------------------------------------------------------------

CREATE TABLE doctors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL
    REFERENCES profiles(id) ON DELETE RESTRICT,
  specialty_id uuid NOT NULL
    REFERENCES specialties(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT doctors_profile_id_unique UNIQUE (profile_id)
);

CREATE UNIQUE INDEX doctors_specialty_id_idx ON doctors (specialty_id);

-- ------------------------------------------------------------
-- clinic
-- Current MVP has a single clinic row.
-- working_days holds active lowercase English day names.
-- ------------------------------------------------------------

CREATE TABLE clinic (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL,
  phone text NOT NULL,
  address text NOT NULL,
  working_days text[] NOT NULL,
  opening_time time NOT NULL,
  closing_time time NOT NULL,
  duration integer NOT NULL,
  buffer_time integer NOT NULL,
  timezone text NOT NULL DEFAULT 'Africa/Cairo',
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT clinic_name_not_empty
    CHECK (length(trim(name)) > 0),
  CONSTRAINT clinic_description_not_empty
    CHECK (length(trim(description)) > 0),
  CONSTRAINT clinic_phone_not_empty
    CHECK (length(trim(phone)) > 0),
  CONSTRAINT clinic_address_not_empty
    CHECK (length(trim(address)) > 0),

  CONSTRAINT clinic_working_days_not_empty
    CHECK (cardinality(working_days) >= 1),
  CONSTRAINT clinic_working_days_allowed
    CHECK (
      working_days <@ ARRAY[
        'sunday',
        'monday',
        'tuesday',
        'wednesday',
        'thursday',
        'friday',
        'saturday'
      ]::text[]
    ),

  CONSTRAINT clinic_working_hours
    CHECK (opening_time < closing_time),
  CONSTRAINT clinic_duration_positive
    CHECK (duration > 0),
  CONSTRAINT clinic_buffer_time_non_negative
    CHECK (buffer_time >= 0),
  CONSTRAINT clinic_timezone_not_empty
    CHECK (length(trim(timezone)) > 0)
);

-- ------------------------------------------------------------
-- appointments
-- type:      regular | follow_up
-- status:    confirmed | in_progress | completed | cancelled
-- prices:    integer EGP, minimum 10
-- snapshots: doctor_id, specialty_id, appointment_price, end_time
-- follow-up: parent_appointment_id always points to the root
--            original regular appointment.
-- Cancellation keeps the row; no physical delete.
-- ------------------------------------------------------------

CREATE TABLE appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  patient_id uuid NOT NULL
    REFERENCES patients(id) ON DELETE RESTRICT,
  doctor_id uuid NOT NULL
    REFERENCES doctors(id) ON DELETE RESTRICT,
  specialty_id uuid NOT NULL
    REFERENCES specialties(id) ON DELETE RESTRICT,

  date date NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,

  type text NOT NULL,
  status text NOT NULL DEFAULT 'confirmed',

  reason text NULL,
  appointment_price integer NOT NULL,

  cancellation_reason text NULL,
  cancelled_by uuid NULL
    REFERENCES profiles(id) ON DELETE RESTRICT,
  cancelled_at timestamptz NULL,

  parent_appointment_id uuid NULL
    REFERENCES appointments(id) ON DELETE RESTRICT,

  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT appointments_type_allowed
    CHECK (type IN ('regular', 'follow_up')),
  CONSTRAINT appointments_status_allowed
    CHECK (status IN ('confirmed', 'in_progress', 'completed', 'cancelled')),
  CONSTRAINT appointments_end_after_start
    CHECK (end_time > start_time),
  CONSTRAINT appointments_price_min
    CHECK (appointment_price >= 10),

  CONSTRAINT appointments_reason_not_empty
    CHECK (reason IS NULL OR length(trim(reason)) > 0),

  CONSTRAINT appointments_parent_shape
    CHECK (
      (type = 'regular' AND parent_appointment_id IS NULL)
      OR
      (type = 'follow_up' AND parent_appointment_id IS NOT NULL)
    ),
  CONSTRAINT appointments_parent_not_self
    CHECK (parent_appointment_id IS NULL OR parent_appointment_id <> id),

  CONSTRAINT appointments_cancellation_reason_allowed
    CHECK (
      cancellation_reason IS NULL
      OR cancellation_reason IN (
        'PATIENT_CANNOT_ATTEND',
        'PATIENT_NO_SHOW',
        'DOCTOR_NO_SHOW'
      )
    ),

  CONSTRAINT appointments_cancelled_fields_required
    CHECK (
      status <> 'cancelled'
      OR (
        cancellation_reason IS NOT NULL
        AND length(trim(cancellation_reason)) > 0
        AND cancelled_by IS NOT NULL
        AND cancelled_at IS NOT NULL
      )
    )
);

-- Same start time backstop per doctor. Cancelled rows do not block.
-- Full overlap + buffer + patient/doctor checks belong to the RPC later.
CREATE UNIQUE INDEX appointments_doctor_start_noncancelled_idx
ON appointments (doctor_id, date, start_time)
WHERE status <> 'cancelled';

-- Lookup indexes.
CREATE INDEX appointments_patient_idx ON appointments (patient_id);
CREATE INDEX appointments_doctor_date_idx ON appointments (doctor_id, date);
CREATE INDEX appointments_specialty_idx ON appointments (specialty_id);
CREATE INDEX appointments_parent_appointment_idx
ON appointments (parent_appointment_id);

-- ------------------------------------------------------------
-- visits
-- One visit per completed appointment.
-- parent_visit_id always points to the root original visit.
-- ------------------------------------------------------------

CREATE TABLE visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL
    REFERENCES appointments(id) ON DELETE RESTRICT,

  parent_visit_id uuid NULL
    REFERENCES visits(id) ON DELETE RESTRICT,

  diagnosis text NOT NULL,
  doctor_notes text NULL,

  visit_date timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT visits_appointment_id_unique UNIQUE (appointment_id),
  CONSTRAINT visits_diagnosis_not_empty
    CHECK (length(trim(diagnosis)) > 0),
  CONSTRAINT visits_doctor_notes_not_empty
    CHECK (doctor_notes IS NULL OR length(trim(doctor_notes)) > 0),
  CONSTRAINT visits_parent_not_self
    CHECK (parent_visit_id IS NULL OR parent_visit_id <> id)
);

CREATE INDEX visits_parent_visit_idx ON visits (parent_visit_id);

-- ------------------------------------------------------------
-- vitals
-- One optional vitals row per visit.
-- Units: temperature °C, blood pressure mmHg as "systolic/diastolic",
-- blood sugar mg/dL, weight kg.
-- ------------------------------------------------------------

CREATE TABLE vitals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visit_id uuid NOT NULL
    REFERENCES visits(id) ON DELETE RESTRICT,

  temperature numeric NULL,
  blood_pressure text NULL,
  blood_sugar numeric NULL,
  weight numeric NULL,
  blood_type text NULL,

  CONSTRAINT vitals_visit_id_unique UNIQUE (visit_id),

  CONSTRAINT vitals_blood_sugar_positive
    CHECK (blood_sugar IS NULL OR blood_sugar > 0),
  CONSTRAINT vitals_weight_positive
    CHECK (weight IS NULL OR weight > 0),

  CONSTRAINT vitals_blood_type_allowed
    CHECK (
      blood_type IS NULL
      OR blood_type IN (
        'A+', 'A-',
        'B+', 'B-',
        'AB+', 'AB-',
        'O+', 'O-'
      )
    ),

  CONSTRAINT vitals_blood_pressure_format
    CHECK (
      blood_pressure IS NULL
      OR CASE
        WHEN blood_pressure ~ '^[0-9]{1,9}/[0-9]{1,9}$' THEN
          split_part(blood_pressure, '/', 1)::integer > 0
          AND split_part(blood_pressure, '/', 2)::integer > 0
          AND split_part(blood_pressure, '/', 1)::integer
              > split_part(blood_pressure, '/', 2)::integer
        ELSE false
      END
    )
);

-- ------------------------------------------------------------
-- medicine
-- Versioned replacement only:
--   edit  -> disable old version, insert new active version
--   stop  -> disable
-- No physical delete, no reactivation.
-- Partial unique index protects active versions only, so an
-- inactive version may coexist with a matching active version.
-- ------------------------------------------------------------

CREATE TABLE medicine (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visit_id uuid NOT NULL
    REFERENCES visits(id) ON DELETE RESTRICT,

  name text NOT NULL,
  dosage text NOT NULL,
  frequency text NOT NULL,
  duration text NOT NULL,
  instructions text NULL,

  is_active boolean NOT NULL DEFAULT true,

  CONSTRAINT medicine_name_not_empty
    CHECK (length(trim(name)) > 0),
  CONSTRAINT medicine_dosage_not_empty
    CHECK (length(trim(dosage)) > 0),
  CONSTRAINT medicine_frequency_not_empty
    CHECK (length(trim(frequency)) > 0),
  CONSTRAINT medicine_duration_not_empty
    CHECK (length(trim(duration)) > 0),
  CONSTRAINT medicine_instructions_not_empty
    CHECK (instructions IS NULL OR length(trim(instructions)) > 0)
);

CREATE UNIQUE INDEX medicine_active_unique_idx
ON medicine (visit_id, name, dosage, frequency, duration)
WHERE is_active;

CREATE INDEX medicine_visit_id_idx ON medicine (visit_id);

-- ------------------------------------------------------------
-- notifications
-- Profile recipients only; no recipient_id duplication.
-- is_read boolean, no read_at.
-- ------------------------------------------------------------

CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL
    REFERENCES profiles(id) ON DELETE RESTRICT,

  type text NOT NULL,
  message text NOT NULL,
  appointment_id uuid NULL
    REFERENCES appointments(id) ON DELETE RESTRICT,

  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT notifications_type_allowed
    CHECK (
      type IN (
        'appointment_created',
        'appointment_cancelled',
        'follow_up_created',
        'patient_registered',
        'medicine_updated',
        'medicine_disabled'
      )
    ),
  CONSTRAINT notifications_message_not_empty
    CHECK (length(trim(message)) > 0)
);

CREATE INDEX notifications_profile_id_idx
ON notifications (profile_id, created_at DESC);

-- ------------------------------------------------------------
-- notification_preferences
-- Missing row means enabled. Unique per user + category.
-- ------------------------------------------------------------

CREATE TABLE notification_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL
    REFERENCES profiles(id) ON DELETE RESTRICT,

  notification_type text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT notification_preferences_type_allowed
    CHECK (
      notification_type IN (
        'appointments',
        'user_registration',
        'medicine'
      )
    ),
  CONSTRAINT notification_preferences_user_type_unique
    UNIQUE (user_id, notification_type)
);
-- not used notification_preferences_user_type_unique do his job
-- CREATE INDEX notification_preferences_user_id_idx
-- ON notification_preferences (user_id);
