"use server";

import { revalidatePath } from "next/cache";
import { AppError } from "@/server/errors";
import { getClinic, updateClinic } from "@/server/operations/clinic";
import {
  createSpecialty,
  disableSpecialty,
  getSpecialties,
  updateSpecialty,
} from "@/server/operations/specialties";
import type {
  ClinicSettings,
  SpecialtyInput,
  SpecialtySettings,
  SpecialtyUpdateInput,
} from "@/role/admin/validations/settings/validation";

export type ClinicActionResult =
  | { success: true; clinic: ClinicSettings }
  | { success: false; error: string };

export type SpecialtiesActionResult =
  | { success: true; specialties: SpecialtySettings[] }
  | { success: false; error: string };

export type SpecialtyActionResult =
  | { success: true; specialty: SpecialtySettings }
  | { success: false; error: string };

export async function getClinicAction(): Promise<ClinicActionResult> {
  try {
    const clinic = await getClinic();
    return { success: true, clinic };
  } catch (error) {
    if (error instanceof AppError) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "An unexpected error occurred" };
  }
}

export async function updateClinicAction(
  input: ClinicSettings,
): Promise<ClinicActionResult> {
  try {
    const clinic = await updateClinic(input);
    revalidatePath("/admin/settings");
    return { success: true, clinic };
  } catch (error) {
    if (error instanceof AppError) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "An unexpected error occurred" };
  }
}

export async function getSpecialtiesAction(): Promise<SpecialtiesActionResult> {
  try {
    const specialties = await getSpecialties();
    return { success: true, specialties };
  } catch (error) {
    if (error instanceof AppError) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "An unexpected error occurred" };
  }
}

export async function createSpecialtyAction(
  input: SpecialtyInput,
): Promise<SpecialtyActionResult> {
  try {
    const specialty = await createSpecialty(input);
    revalidatePath("/admin/settings");
    return { success: true, specialty };
  } catch (error) {
    if (error instanceof AppError) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "An unexpected error occurred" };
  }
}

export async function updateSpecialtyAction(
  input: SpecialtyUpdateInput,
): Promise<SpecialtyActionResult> {
  try {
    const specialty = await updateSpecialty(input);
    revalidatePath("/admin/settings");
    return { success: true, specialty };
  } catch (error) {
    if (error instanceof AppError) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "An unexpected error occurred" };
  }
}

export async function disableSpecialtyAction(
  id: string,
): Promise<SpecialtyActionResult> {
  try {
    const specialty = await disableSpecialty(id);
    revalidatePath("/admin/settings");
    return { success: true, specialty };
  } catch (error) {
    if (error instanceof AppError) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "An unexpected error occurred" };
  }
}
