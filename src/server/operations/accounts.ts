import { requireActor } from "../auth";
import { AppError, appErrorFromRpc } from "../errors";
import { getAdminClient } from "../supabase-admin";
import {
  asDoctorUser,
  asPatientUser,
  firstEmbedded,
  getAuthEmails,
  isAlreadyInUseError,
  loadAccountRecord,
  normalizePhoneDigits,
  parseAccountRecord,
  rollbackDoctor,
  rollbackPatient,
} from "../helpers/auth";
import { parseInput } from "../validation";
import {
  createDoctorSchema,
  createPatientSchema,
  disableAccountSchema,
  getDoctorSpecialtyOptionsSchema,
  updateDoctorSchema,
  updatePatientSchema,
  type CreateDoctorInput,
  type CreatePatientInput,
  type UpdateDoctorInput,
  type UpdatePatientInput,
} from "@/shared/validation/user-management";
import type {
  CurrentDoctorRow,
  CurrentPatientRow,
  ProfileRow,
} from "@/shared/types/auth";
import type {
  DoctorUser,
  PatientUser,
  UserRecord,
} from "@/role/admin/types/user-management";

/**
 * Lists every Doctor and Patient account (including disabled ones).
 * Admin accounts are never returned.
 *
 * Emails live in auth.users, so they are read through the admin client
 * and mapped by profile id. All other fields come from public tables
 * through the logged-in session (RLS still applies).
 */
export async function getUsers(): Promise<UserRecord[]> {
  const { supabase } = await requireActor(["admin"]);

  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, name, role, is_active, created_at, doctors(id, specialty_id, specialties(name)), patients(id, phone, date_of_birth, gender)",
    )
    .in("role", ["doctor", "patient"])
    .order("created_at", { ascending: false });

  if (error) {
    throw appErrorFromRpc(error);
  }

  const profiles = (data ?? []) as unknown as ProfileRow[];
  const hasDoctors = profiles.some((profile) => profile.role === "doctor");
  const emails = hasDoctors ? await getAuthEmails() : new Map<string, string>();

  const users: UserRecord[] = [];

  for (const profile of profiles) {
    if (profile.role === "doctor") {
      const doctor = firstEmbedded(profile.doctors);

      if (!doctor) {
        throw new AppError(
          "UNKNOWN",
          "Doctor profile is missing its doctor record",
        );
      }

      const specialty = firstEmbedded(doctor.specialties);

      users.push({
        id: profile.id,
        role: "doctor",
        name: profile.name,
        isActive: profile.is_active,
        createdAt: profile.created_at,
        doctorId: doctor.id,
        email: emails.get(profile.id) ?? "",
        specialtyId: doctor.specialty_id,
        specialtyName: specialty?.name ?? "",
      } satisfies DoctorUser);
    } else {
      const patient = firstEmbedded(profile.patients);

      if (!patient) {
        throw new AppError(
          "UNKNOWN",
          "Patient profile is missing its patient record",
        );
      }

      users.push({
        id: profile.id,
        role: "patient",
        name: profile.name,
        isActive: profile.is_active,
        createdAt: profile.created_at,
        patientId: patient.id,
        phone: patient.phone,
        dateOfBirth: patient.date_of_birth,
        gender: patient.gender,
      } satisfies PatientUser);
    }
  }

  return users;
}

export type DoctorSpecialtyOption = {
  id: string;
  name: string;
};

/**
 * Active specialties not linked to any doctor (Admin doctor form only).
 * When editing a doctor, the doctor's own specialty is excluded too.
 */
export async function getDoctorSpecialtyOptions(
  profileId?: string | null,
): Promise<DoctorSpecialtyOption[]> {
  const { supabase } = await requireActor(["admin"]);
  const data = parseInput(getDoctorSpecialtyOptionsSchema, { profileId });

  const { data: specialties, error } = await supabase.rpc(
    "get_doctor_specialty_options",
    {
      p_profile_id: data.profileId ?? null,
    },
  );

  if (error) {
    throw appErrorFromRpc(error);
  }

  return (Array.isArray(specialties)
    ? specialties
    : []) as DoctorSpecialtyOption[];
}

/**
 * Admin creates a Patient.
 *
 * Two systems are involved:
 *   1. Supabase Auth  -> auth user (service_role)
 *   2. public tables  -> profiles + patients (trusted RPC)
 *
 * They cannot share one transaction, so a failed profile step
 * removes the auth user again.
 */
export async function createPatient(
  input: CreatePatientInput,
): Promise<UserRecord> {
  const { supabase } = await requireActor(["admin"]);
  const data = parseInput(createPatientSchema, input);
  const admin = getAdminClient();

  const { data: created, error: authError } = await admin.auth.admin.createUser(
    {
      phone: data.phone,
      password: data.password,
      phone_confirm: true,
      user_metadata: {
        name: data.name,
        role: "patient",
      },
    },
  );

  if (authError || !created.user) {
    if (isAlreadyInUseError(authError ?? {})) {
      throw new AppError("CONFLICT", "This phone number is already in use");
    }

    throw new AppError(
      "UNKNOWN",
      authError?.message ?? "Could not create the patient account",
    );
  }

  const userId = created.user.id;

  const { error } = await supabase.rpc("create_patient_account", {
    p_profile_id: userId,
    p_name: data.name,
    p_phone: data.phone,
    p_date_of_birth: data.dateOfBirth,
    p_gender: data.gender,
  });

  if (error) {
    // Roll back the auth user so the phone can be used again.
    await admin.auth.admin.deleteUser(userId);
    throw appErrorFromRpc(error);
  }

  const record = await loadAccountRecord(supabase, userId);
  return asPatientUser(record);
}

/**
 * Admin creates a Doctor.
 * Same two-step flow as createPatient.
 */
export async function createDoctor(
  input: CreateDoctorInput,
): Promise<UserRecord> {
  const { supabase } = await requireActor(["admin"]);
  const data = parseInput(createDoctorSchema, input);
  const admin = getAdminClient();

  const { data: created, error: authError } = await admin.auth.admin.createUser(
    {
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: {
        name: data.name,
        role: "doctor",
      },
    },
  );

  if (authError || !created.user) {
    if (isAlreadyInUseError(authError ?? {})) {
      throw new AppError("CONFLICT", "This email is already in use");
    }

    throw new AppError(
      "UNKNOWN",
      authError?.message ?? "Could not create the doctor account",
    );
  }

  const userId = created.user.id;

  const { error } = await supabase.rpc("create_doctor_account", {
    p_profile_id: userId,
    p_name: data.name,
    p_specialty_id: data.specialtyId,
  });

  if (error) {
    await admin.auth.admin.deleteUser(userId);
    throw appErrorFromRpc(error);
  }

  const record = await loadAccountRecord(supabase, userId);
  return asDoctorUser(record, data.email);
}

/**
 * Admin updates a Doctor: name, specialty, and login email.
 *
 * Public tables are updated first through the trusted RPC.
 * Auth email is updated afterwards; if it fails, the public row is
 * restored to its previous values (compensation).
 */
export async function updateDoctor(
  input: UpdateDoctorInput,
): Promise<UserRecord> {
  const { supabase } = await requireActor(["admin"]);
  const data = parseInput(updateDoctorSchema, input);
  const admin = getAdminClient();

  const { data: authData, error: authReadError } =
    await admin.auth.admin.getUserById(data.profileId);

  if (authReadError || !authData.user) {
    throw new AppError("NOT_FOUND", "User not found");
  }

  const previousEmail = authData.user.email ?? "";

  const { data: currentData, error: currentError } = await supabase
    .from("profiles")
    .select("name, doctors(specialty_id)")
    .eq("id", data.profileId)
    .maybeSingle();

  if (currentError) {
    throw appErrorFromRpc(currentError);
  }

  if (!currentData) {
    throw new AppError("NOT_FOUND", "User not found");
  }

  const currentProfile = currentData as unknown as CurrentDoctorRow;
  const currentDoctor = firstEmbedded(currentProfile.doctors);

  if (!currentDoctor) {
    throw new AppError("NOT_FOUND", "Doctor record not found");
  }

  const { data: recordData, error: rpcError } = await supabase.rpc(
    "update_doctor_account",
    {
      p_profile_id: data.profileId,
      p_name: data.name,
      p_specialty_id: data.specialtyId,
    },
  );

  if (rpcError) {
    throw appErrorFromRpc(rpcError);
  }

  const record = parseAccountRecord(recordData);
  const emailChanged =
    previousEmail.trim().toLowerCase() !== data.email.trim().toLowerCase();

  if (!emailChanged) {
    return asDoctorUser(record, previousEmail);
  }

  const { error: authError } = await admin.auth.admin.updateUserById(
    data.profileId,
    {
      email: data.email,
      email_confirm: true,
    },
  );

  if (authError) {
    const rollbackError = await rollbackDoctor(
      supabase,
      data.profileId,
      currentProfile.name,
      currentDoctor.specialty_id,
    );

    const conflict = isAlreadyInUseError(authError);
    const originalMessage = conflict
      ? "This email is already in use"
      : (authError.message ?? "Could not update the doctor email");

    throw new AppError(
      conflict ? "CONFLICT" : "UNKNOWN",
      rollbackError
        ? `${originalMessage}. Rollback failed: ${rollbackError}`
        : originalMessage,
    );
  }

  return asDoctorUser(record, data.email);
}

/**
 * Admin updates a Patient: name, phone, date of birth, gender.
 *
 * Public tables are updated first through the trusted RPC.
 * Auth phone is updated afterwards; if it fails, the public row is
 * restored to its previous values (compensation).
 */
export async function updatePatient(
  input: UpdatePatientInput,
): Promise<UserRecord> {
  const { supabase } = await requireActor(["admin"]);
  const data = parseInput(updatePatientSchema, input);
  const admin = getAdminClient();

  const { data: authData, error: authReadError } =
    await admin.auth.admin.getUserById(data.profileId);

  if (authReadError || !authData.user) {
    throw new AppError("NOT_FOUND", "User not found");
  }

  const previousPhoneDigits = normalizePhoneDigits(authData.user.phone);

  const { data: currentData, error: currentError } = await supabase
    .from("profiles")
    .select("name, patients(phone, date_of_birth, gender)")
    .eq("id", data.profileId)
    .maybeSingle();

  if (currentError) {
    throw appErrorFromRpc(currentError);
  }

  if (!currentData) {
    throw new AppError("NOT_FOUND", "User not found");
  }

  const currentProfile = currentData as unknown as CurrentPatientRow;
  const currentPatient = firstEmbedded(currentProfile.patients);

  if (!currentPatient) {
    throw new AppError("NOT_FOUND", "Patient record not found");
  }

  const { data: recordData, error: rpcError } = await supabase.rpc(
    "update_patient_account",
    {
      p_profile_id: data.profileId,
      p_name: data.name,
      p_phone: data.phone,
      p_date_of_birth: data.dateOfBirth,
      p_gender: data.gender,
    },
  );

  if (rpcError) {
    throw appErrorFromRpc(rpcError);
  }

  const record = parseAccountRecord(recordData);
  const phoneChanged = previousPhoneDigits !== normalizePhoneDigits(data.phone);

  if (!phoneChanged) {
    return asPatientUser(record);
  }

  const { error: authError } = await admin.auth.admin.updateUserById(
    data.profileId,
    {
      phone: data.phone,
      phone_confirm: true,
    },
  );

  if (authError) {
    const rollbackError = await rollbackPatient(
      supabase,
      data.profileId,
      currentProfile.name,
      currentPatient,
    );

    const conflict = isAlreadyInUseError(authError);
    const originalMessage = conflict
      ? "This phone number is already in use"
      : (authError.message ?? "Could not update the patient phone");

    throw new AppError(
      conflict ? "CONFLICT" : "UNKNOWN",
      rollbackError
        ? `${originalMessage}. Rollback failed: ${rollbackError}`
        : originalMessage,
    );
  }

  return asPatientUser(record);
}

/**
 * Admin disables a Patient or Doctor.
 * Logical disable only: no physical delete.
 * Blocks when the account still has upcoming appointments.
 */
export async function disableAccount(profileId: string): Promise<void> {
  const { supabase } = await requireActor(["admin"]);
  const data = parseInput(disableAccountSchema, { profileId });

  const { error } = await supabase.rpc("disable_account", {
    p_profile_id: data.profileId,
  });

  if (error) {
    throw appErrorFromRpc(error);
  }
}
