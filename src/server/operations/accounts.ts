import { requireActor } from "../auth";
import { AppError, appErrorFromRpc } from "../errors";
import { getAdminClient } from "../supabase-admin";
import {
  createDoctorSchema,
  createPatientSchema,
  disableAccountSchema,
  parseInput,
  type CreateDoctorInput,
  type CreatePatientInput,
} from "../validation";

export type CreatePatientResult = {
  userId: string;
  patientId: string;
};

export type CreateDoctorResult = {
  userId: string;
  doctorId: string;
};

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
): Promise<CreatePatientResult> {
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
    if (
      authError?.code === "phone_exists" ||
      authError?.message.toLowerCase().includes("already")
    ) {
      throw new AppError("CONFLICT", "This phone number is already in use");
    }

    throw new AppError(
      "UNKNOWN",
      authError?.message ?? "Could not create the patient account",
    );
  }

  const userId = created.user.id;

  const { data: patientId, error } = await supabase.rpc(
    "create_patient_account",
    {
      p_profile_id: userId,
      p_name: data.name,
      p_phone: data.phone,
      p_date_of_birth: data.dateOfBirth,
      p_gender: data.gender,
    },
  );

  if (error) {
    // Roll back the auth user so the phone can be used again.
    await admin.auth.admin.deleteUser(userId);
    throw appErrorFromRpc(error);
  }

  return { userId, patientId: patientId as string };
}

/**
 * Admin creates a Doctor.
 * Same two-step flow as createPatient.
 */
export async function createDoctor(
  input: CreateDoctorInput,
): Promise<CreateDoctorResult> {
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
    if (
      authError?.code === "email_exists" ||
      authError?.message.toLowerCase().includes("already")
    ) {
      throw new AppError("CONFLICT", "This email is already in use");
    }

    throw new AppError(
      "UNKNOWN",
      authError?.message ?? "Could not create the doctor account",
    );
  }

  const userId = created.user.id;

  const { data: doctorId, error } = await supabase.rpc(
    "create_doctor_account",
    {
      p_profile_id: userId,
      p_name: data.name,
      p_specialty_id: data.specialtyId,
    },
  );

  if (error) {
    await admin.auth.admin.deleteUser(userId);
    throw appErrorFromRpc(error);
  }

  return { userId, doctorId: doctorId as string };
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
