export type AuthErrorLike = {
  code?: string;
  message?: string;
};

export type DoctorEmbed = {
  id: string;
  specialty_id: string;
  specialties: { name: string } | { name: string }[] | null;
};

export type PatientEmbed = {
  id: string;
  phone: string;
  date_of_birth: string;
  gender: "male" | "female";
};

export type ProfileRow = {
  id: string;
  name: string;
  role: "doctor" | "patient" | "admin";
  is_active: boolean;
  created_at: string;
  doctors: DoctorEmbed | DoctorEmbed[] | null;
  patients: PatientEmbed | PatientEmbed[] | null;
};

export type CurrentDoctorRow = {
  name: string;
  doctors: { specialty_id: string } | { specialty_id: string }[] | null;
};

export type CurrentPatientRow = {
  name: string;
  patients: PatientEmbed | PatientEmbed[] | null;
};

// ------------------------------------------------------------
// Account records (shared between RPC payloads and UI)
// ------------------------------------------------------------

export type AccountBaseData = {
  id: string;
  name: string;
  isActive: boolean;
  createdAt: string;
};

export type DoctorAccountData = AccountBaseData & {
  role: "doctor";
  doctorId: string;
  specialtyId: string;
  specialtyName: string;
};

export type PatientAccountData = AccountBaseData & {
  role: "patient";
  patientId: string;
  phone: string;
  dateOfBirth: string;
  gender: "male" | "female";
};

export type AccountRecordData = DoctorAccountData | PatientAccountData;
