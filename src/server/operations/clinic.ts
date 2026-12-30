import { requireActor } from "../auth";
import { AppError, appErrorFromRpc } from "../errors";
import { parseInput } from "../validation";
import {
  clinicSettingsSchema,
  type ClinicSettings,
} from "@/role/admin/validations/settings/validation";

const CLINIC_COLUMNS =
  "id, name, description, phone, address, working_days, opening_time, closing_time, duration, buffer_time, timezone";

/**
 * Postgres returns time columns as HH:MM:SS.
 * The form uses <input type="time">, which expects HH:MM.
 */
function toHourMinute(value: string): string {
  return value.slice(0, 5);
}

function normalizeClinic(row: ClinicSettings): ClinicSettings {
  return {
    ...row,
    opening_time: toHourMinute(row.opening_time),
    closing_time: toHourMinute(row.closing_time),
  };
}

/**
 * Reads the single clinic row.
 * All active roles can read clinic settings; RLS still applies.
 */
export async function getClinic(): Promise<ClinicSettings> {
  const { supabase } = await requireActor();

  const { data, error } = await supabase
    .from("clinic")
    .select(CLINIC_COLUMNS)
    .limit(1)
    .maybeSingle<ClinicSettings>();

  if (error) {
    throw appErrorFromRpc(error);
  }

  if (!data) {
    throw new AppError("NOT_FOUND", "Clinic settings not found");
  }

  return normalizeClinic(data);
}

/**
 * Updates the clinic row directly under RLS.
 * The CHECK constraints validate the same rules as the Zod schema.
 * timezone is read-only and is never part of the update payload.
 */
export async function updateClinic(
  input: ClinicSettings,
): Promise<ClinicSettings> {
  const { supabase } = await requireActor(["admin"]);
  const data = parseInput(clinicSettingsSchema, input);

  const { data: updated, error } = await supabase
    .from("clinic")
    .update({
      name: data.name,
      description: data.description,
      phone: data.phone,
      address: data.address,
      working_days: data.working_days,
      opening_time: data.opening_time,
      closing_time: data.closing_time,
      duration: data.duration,
      buffer_time: data.buffer_time,
    })
    .eq("id", data.id)
    .select(CLINIC_COLUMNS)
    .maybeSingle<ClinicSettings>();

  if (error) {
    throw appErrorFromRpc(error);
  }

  if (!updated) {
    throw new AppError("NOT_FOUND", "Clinic settings not found");
  }

  return normalizeClinic(updated);
}
