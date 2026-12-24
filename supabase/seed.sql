-- ============================================================
-- Local seed data (development only)
--
-- One row per role:
--   admin@clinic.local     / Admin12345
--   doctor@clinic.local    / Doctor12345
--   +201012345678          / Patient12345
--
-- Also adds one specialty (required by doctors) and one clinic row.
-- ============================================================

-- ------------------------------------------------------------
-- Auth users
-- ------------------------------------------------------------

INSERT INTO auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  phone,
  phone_confirmed_at,
  confirmation_token,
  recovery_token,
  email_change_token_new,
  email_change,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at
)
VALUES
  (
    '00000000-0000-0000-0000-000000000000',
    '11111111-1111-4111-8111-111111111111',
    'authenticated',
    'authenticated',
    'admin@clinic.local',
    extensions.crypt('Admin12345', extensions.gen_salt('bf')),
    now(),
    NULL,
    NULL,
    '',
    '',
    '',
    '',
    '{"provider":"email","providers":["email"]}',
    '{"name":"Clinic Admin","role":"admin"}',
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '22222222-2222-4222-8222-222222222222',
    'authenticated',
    'authenticated',
    'doctor@clinic.local',
    extensions.crypt('Doctor12345', extensions.gen_salt('bf')),
    now(),
    NULL,
    NULL,
    '',
    '',
    '',
    '',
    '{"provider":"email","providers":["email"]}',
    '{"name":"Dr. Sarah Johnson","role":"doctor"}',
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '33333333-3333-4333-8333-333333333333',
    'authenticated',
    'authenticated',
    NULL,
    extensions.crypt('Patient12345', extensions.gen_salt('bf')),
    NULL,
    -- GoTrue stores phone numbers without the leading "+" (normalized digits).
    '201012345678',
    now(),
    '',
    '',
    '',
    '',
    '{"provider":"phone","providers":["phone"]}',
    '{"name":"John Doe","role":"patient"}',
    now(),
    now()
  );

-- ------------------------------------------------------------
-- Auth identities (needed so sign-in finds the user)
-- ------------------------------------------------------------

INSERT INTO auth.identities (
  provider_id,
  user_id,
  identity_data,
  provider,
  last_sign_in_at,
  created_at,
  updated_at
)
VALUES
  (
    'admin@clinic.local',
    '11111111-1111-4111-8111-111111111111',
    '{"sub":"11111111-1111-4111-8111-111111111111","email":"admin@clinic.local","email_verified":true,"phone_verified":false}',
    'email',
    now(),
    now(),
    now()
  ),
  (
    'doctor@clinic.local',
    '22222222-2222-4222-8222-222222222222',
    '{"sub":"22222222-2222-4222-8222-222222222222","email":"doctor@clinic.local","email_verified":true,"phone_verified":false}',
    'email',
    now(),
    now(),
    now()
  ),
  (
    '+201012345678',
    '33333333-3333-4333-8333-333333333333',
    '{"sub":"33333333-3333-4333-8333-333333333333","phone":"+201012345678","phone_verified":true,"email_verified":false}',
    'phone',
    now(),
    now(),
    now()
  );

-- ------------------------------------------------------------
-- Profiles (one per auth user)
-- ------------------------------------------------------------

INSERT INTO public.profiles (id, name, role, is_active)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'Clinic Admin', 'admin', true),
  ('22222222-2222-4222-8222-222222222222', 'Dr. Sarah Johnson', 'doctor', true),
  ('33333333-3333-4333-8333-333333333333', 'John Doe', 'patient', true);

-- ------------------------------------------------------------
-- Specialty + doctor
-- ------------------------------------------------------------

INSERT INTO public.specialties (id, name, consultation_price, follow_up_price)
VALUES (
  '44444444-4444-4444-8444-444444444444',
  'General Physician',
  200,
  100
);

INSERT INTO public.doctors (id, profile_id, specialty_id)
VALUES (
  '77777777-7777-4777-8777-777777777777',
  '22222222-2222-4222-8222-222222222222',
  '44444444-4444-4444-8444-444444444444'
);

-- ------------------------------------------------------------
-- Patient
-- ------------------------------------------------------------

INSERT INTO public.patients (id, profile_id, phone, date_of_birth, gender)
VALUES (
  '66666666-6666-4666-8666-666666666666',
  '33333333-3333-4333-8333-333333333333',
  '+201012345678',
  '1995-04-12',
  'male'
);

-- ------------------------------------------------------------
-- Notification preferences
-- ------------------------------------------------------------

INSERT INTO public.notification_preferences (user_id, notification_type)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'user_registration'),
  ('22222222-2222-4222-8222-222222222222', 'appointments'),
  ('33333333-3333-4333-8333-333333333333', 'appointments'),
  ('33333333-3333-4333-8333-333333333333', 'medicine');

-- ------------------------------------------------------------
-- Clinic settings (single row for now)
-- ------------------------------------------------------------

INSERT INTO public.clinic (
  id,
  name,
  description,
  phone,
  address,
  working_days,
  opening_time,
  closing_time,
  duration,
  buffer_time,
  timezone
)
VALUES (
  '55555555-5555-4555-8555-555555555555',
  'HealthCare Clinic',
  'General clinic for appointments and follow-ups.',
  '01239482371',
  '12 Nile Street, Cairo',
  ARRAY['sunday', 'monday', 'tuesday', 'wednesday', 'thursday'],
  '09:00',
  '17:00',
  30,
  10,
  'Africa/Cairo'
);
