"use server";

import { revalidatePath } from "next/cache";
import { AppError } from "@/server/errors";
import { getClinic } from "@/server/operations/clinic";
import {
  cancelAppointment,
  createAppointment,
  getBookedTimes,
  getPatientBookingSpecialties,
} from "@/server/operations/appointments";
import type { ClinicSettings } from "@/role/admin/validations/settings/validation";
import type {
  AppointmentListRecord,
  BookedTimeRange,
  PatientBookingSpecialty,
} from "@/shared/types/appointment";
import type {
  CancelAppointmentInput,
  CreateAppointmentInput,
  GetBookedTimesInput,
} from "@/shared/validation/appointment";

export type CreateAppointmentActionResult =
  | { success: true; appointment: AppointmentListRecord }
  | { success: false; error: string };

export type CancelAppointmentActionResult =
  | { success: true }
  | { success: false; error: string };

export type PatientBookingSpecialtiesActionResult =
  | { success: true; specialties: PatientBookingSpecialty[] }
  | { success: false; error: string };

export type BookedTimesActionResult =
  | { success: true; ranges: BookedTimeRange[] }
  | { success: false; error: string };

export type ClinicInfoActionResult =
  | { success: true; clinic: ClinicSettings }
  | { success: false; error: string };

function toErrorMessage(error: unknown): string {
  if (error instanceof AppError) {
    return error.message;
  }
  return "An unexpected error occurred";
}

function revalidateAppointmentPages() {
  revalidatePath("/patient/appointments");
  revalidatePath("/doctor/appointments");
  revalidatePath("/admin/appointments");
}

export async function createAppointmentAction(
  input: CreateAppointmentInput,
): Promise<CreateAppointmentActionResult> {
  try {
    const appointment = await createAppointment(input);
    revalidateAppointmentPages();
    return { success: true, appointment };
  } catch (error) {
    return { success: false, error: toErrorMessage(error) };
  }
}

export async function cancelAppointmentAction(
  input: CancelAppointmentInput,
): Promise<CancelAppointmentActionResult> {
  try {
    await cancelAppointment(input);
    revalidateAppointmentPages();
    return { success: true };
  } catch (error) {
    return { success: false, error: toErrorMessage(error) };
  }
}

export async function getPatientBookingSpecialtiesAction(): Promise<PatientBookingSpecialtiesActionResult> {
  try {
    const specialties = await getPatientBookingSpecialties();
    return { success: true, specialties };
  } catch (error) {
    return { success: false, error: toErrorMessage(error) };
  }
}

export async function getBookedTimesAction(
  input: GetBookedTimesInput,
): Promise<BookedTimesActionResult> {
  try {
    const ranges = await getBookedTimes(input);
    return { success: true, ranges };
  } catch (error) {
    return { success: false, error: toErrorMessage(error) };
  }
}

export async function getClinicInfoAction(): Promise<ClinicInfoActionResult> {
  try {
    const clinic = await getClinic();
    return { success: true, clinic };
  } catch (error) {
    return { success: false, error: toErrorMessage(error) };
  }
}
