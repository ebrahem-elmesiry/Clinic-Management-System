"use server";

import { revalidatePath } from "next/cache";
import { AppError } from "@/server/errors";
import {
  createDoctor,
  createPatient,
  disableAccount,
  getDoctorSpecialtyOptions,
  getUsers,
  updateDoctor,
  updatePatient,
} from "@/server/operations/accounts";
import {
  normalizePhone,
  type CreateDoctorInput,
  type CreatePatientInput,
  type UpdateDoctorInput,
  type UpdatePatientInput,
} from "@/shared/validation/user-management";
import type {
  SpecialtyOption,
  UserRecord,
} from "@/role/admin/types/user-management";

export type UsersActionResult =
  | { success: true; users: UserRecord[] }
  | { success: false; error: string };

export type SpecialtiesOptionsActionResult =
  | { success: true; specialties: SpecialtyOption[] }
  | { success: false; error: string };

export type AccountActionResult =
  | { success: true; user: UserRecord }
  | { success: false; error: string };

export type DisableAccountActionResult =
  | { success: true }
  | { success: false; error: string };

function toErrorMessage(error: unknown): string {
  if (error instanceof AppError) {
    return error.message;
  }
  return "An unexpected error occurred";
}

export async function getUsersAction(): Promise<UsersActionResult> {
  try {
    const users = await getUsers();
    return { success: true, users };
  } catch (error) {
    return { success: false, error: toErrorMessage(error) };
  }
}

export async function getDoctorSpecialtyOptionsAction(
  profileId: string | null,
): Promise<SpecialtiesOptionsActionResult> {
  try {
    const specialties = await getDoctorSpecialtyOptions(profileId);
    return { success: true, specialties };
  } catch (error) {
    return { success: false, error: toErrorMessage(error) };
  }
}

export async function createDoctorAction(
  input: CreateDoctorInput,
): Promise<AccountActionResult> {
  try {
    const user = await createDoctor(input);
    revalidatePath("/admin/user-management");
    return { success: true, user };
  } catch (error) {
    return { success: false, error: toErrorMessage(error) };
  }
}

export async function updateDoctorAction(
  input: UpdateDoctorInput,
): Promise<AccountActionResult> {
  try {
    const user = await updateDoctor(input);
    revalidatePath("/admin/user-management");
    return { success: true, user };
  } catch (error) {
    return { success: false, error: toErrorMessage(error) };
  }
}

export async function createPatientAction(
  input: CreatePatientInput,
): Promise<AccountActionResult> {
  try {
    const phone = normalizePhone(input.phone);
    if (!phone) {
      return { success: false, error: "Enter a valid phone number" };
    }

    const user = await createPatient({ ...input, phone });
    revalidatePath("/admin/user-management");
    return { success: true, user };
  } catch (error) {
    return { success: false, error: toErrorMessage(error) };
  }
}

export async function updatePatientAction(
  input: UpdatePatientInput,
): Promise<AccountActionResult> {
  try {
    const phone = normalizePhone(input.phone);
    if (!phone) {
      return { success: false, error: "Enter a valid phone number" };
    }

    const user = await updatePatient({ ...input, phone });
    revalidatePath("/admin/user-management");
    return { success: true, user };
  } catch (error) {
    return { success: false, error: toErrorMessage(error) };
  }
}

export async function disableAccountAction(
  profileId: string,
): Promise<DisableAccountActionResult> {
  try {
    await disableAccount(profileId);
    revalidatePath("/admin/user-management");
    return { success: true };
  } catch (error) {
    return { success: false, error: toErrorMessage(error) };
  }
}
