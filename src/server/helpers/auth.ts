import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError, appErrorFromRpc } from "../errors";
import { getAdminClient } from "../supabase-admin";
import type {
  AccountRecordData,
  AuthErrorLike,
  PatientEmbed,
} from "@/shared/types/auth";
import type { DoctorUser, PatientUser } from "@/role/admin/types/user-management";

export function firstEmbedded<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export function isAlreadyInUseError(error: AuthErrorLike): boolean {
  const code = error.code ?? "";
  const message = (error.message ?? "").toLowerCase();

  return (
    code === "email_exists" ||
    code === "phone_exists" ||
    code === "user_already_exists" ||
    message.includes("already")
  );
}

export function normalizePhoneDigits(
  phone: string | null | undefined,
): string {
  return (phone ?? "").replace(/\D/g, "");
}

export function parseAccountRecord(data: unknown): AccountRecordData {
  if (!data || typeof data !== "object") {
    throw new AppError("UNKNOWN", "Could not read the saved account");
  }

  const row = data as Record<string, unknown>;

  if (
    row.role === "doctor" &&
    typeof row.id === "string" &&
    typeof row.name === "string" &&
    typeof row.isActive === "boolean" &&
    typeof row.createdAt === "string" &&
    typeof row.doctorId === "string" &&
    typeof row.specialtyId === "string" &&
    typeof row.specialtyName === "string"
  ) {
    return {
      id: row.id,
      role: "doctor",
      name: row.name,
      isActive: row.isActive,
      createdAt: row.createdAt,
      doctorId: row.doctorId,
      specialtyId: row.specialtyId,
      specialtyName: row.specialtyName,
    };
  }

  if (
    row.role === "patient" &&
    typeof row.id === "string" &&
    typeof row.name === "string" &&
    typeof row.isActive === "boolean" &&
    typeof row.createdAt === "string" &&
    typeof row.patientId === "string" &&
    typeof row.phone === "string" &&
    typeof row.dateOfBirth === "string" &&
    (row.gender === "male" || row.gender === "female")
  ) {
    return {
      id: row.id,
      role: "patient",
      name: row.name,
      isActive: row.isActive,
      createdAt: row.createdAt,
      patientId: row.patientId,
      phone: row.phone,
      dateOfBirth: row.dateOfBirth,
      gender: row.gender,
    };
  }

  throw new AppError("UNKNOWN", "Could not read the saved account");
}

export function asDoctorUser(
  record: AccountRecordData,
  email: string,
): DoctorUser {
  if (record.role !== "doctor") {
    throw new AppError("UNKNOWN", "The saved account is not a doctor");
  }

  return {
    id: record.id,
    role: "doctor",
    name: record.name,
    isActive: record.isActive,
    createdAt: record.createdAt,
    doctorId: record.doctorId,
    email,
    specialtyId: record.specialtyId,
    specialtyName: record.specialtyName,
  };
}

export function asPatientUser(record: AccountRecordData): PatientUser {
  if (record.role !== "patient") {
    throw new AppError("UNKNOWN", "The saved account is not a patient");
  }

  return {
    id: record.id,
    role: "patient",
    name: record.name,
    isActive: record.isActive,
    createdAt: record.createdAt,
    patientId: record.patientId,
    phone: record.phone,
    dateOfBirth: record.dateOfBirth,
    gender: record.gender,
  };
}

export async function loadAccountRecord(
  supabase: SupabaseClient,
  profileId: string,
): Promise<AccountRecordData> {
  const { data, error } = await supabase.rpc("get_account_record", {
    p_profile_id: profileId,
  });

  if (error) {
    throw appErrorFromRpc(error);
  }

  return parseAccountRecord(data);
}

export async function getAuthEmails(): Promise<Map<string, string>> {
  const admin = getAdminClient();
  const emails = new Map<string, string>();
  const perPage = 1000;

  for (let page = 1; ; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });

    if (error) {
      throw new AppError(
        "UNKNOWN",
        error.message ?? "Could not load user emails",
      );
    }

    for (const user of data.users) {
      if (user.email) emails.set(user.id, user.email);
    }

    if (data.users.length < perPage) break;
  }

  return emails;
}

export async function rollbackDoctor(
  supabase: SupabaseClient,
  profileId: string,
  name: string,
  specialtyId: string,
): Promise<string | null> {
  try {
    const { error } = await supabase.rpc("update_doctor_account", {
      p_profile_id: profileId,
      p_name: name,
      p_specialty_id: specialtyId,
    });

    if (!error) return null;
    return appErrorFromRpc(error).message;
  } catch (error) {
    return error instanceof Error ? error.message : "Unknown rollback error";
  }
}

export async function rollbackPatient(
  supabase: SupabaseClient,
  profileId: string,
  name: string,
  patient: PatientEmbed,
): Promise<string | null> {
  try {
    const { error } = await supabase.rpc("update_patient_account", {
      p_profile_id: profileId,
      p_name: name,
      p_phone: patient.phone,
      p_date_of_birth: patient.date_of_birth,
      p_gender: patient.gender,
    });

    if (!error) return null;
    return appErrorFromRpc(error).message;
  } catch (error) {
    return error instanceof Error ? error.message : "Unknown rollback error";
  }
}
