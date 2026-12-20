"use server";

import { revalidatePath } from "next/cache";
import { AppError } from "@/server/errors";
import { getClinic, updateClinic } from "@/server/operations/clinic";
import type { ClinicSettings } from "@/role/admin/validations/settings/validation";

export type ClinicActionResult =
  | { success: true; clinic: ClinicSettings }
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
