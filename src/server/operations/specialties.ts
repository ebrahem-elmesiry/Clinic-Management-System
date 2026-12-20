import { requireActor } from "../auth";
import { AppError, appErrorFromRpc } from "../errors";
import { parseInput } from "../validation";
import {
  specialtyIdSchema,
  specialtySchema,
  specialtyUpdateSchema,
  type SpecialtyInput,
  type SpecialtySettings,
  type SpecialtyUpdateInput,
} from "@/role/admin/validations/settings/validation";

const SPECIALTY_COLUMNS =
  "id, name, consultation_price, follow_up_price, is_active";

function toSpecialtyError(error: Parameters<typeof appErrorFromRpc>[0]) {
  const appError = appErrorFromRpc(error);

  if (appError.sqlState === "23505") {
    return new AppError(
      "CONFLICT",
      "A specialty with this name already exists",
    );
  }

  return appError;
}

/**
 * Reads every specialty, including disabled rows.
 * Runs as the logged-in admin; RLS still applies.
 */
export async function getSpecialties(): Promise<SpecialtySettings[]> {
  const { supabase } = await requireActor(["admin"]);

  const { data, error } = await supabase
    .from("specialties")
    .select(SPECIALTY_COLUMNS)
    .order("name", { ascending: true });

  if (error) {
    throw appErrorFromRpc(error);
  }

  return (data ?? []) as SpecialtySettings[];
}

/**
 * Creates an active specialty.
 * The unique name index and the price CHECK constraints still apply.
 */
export async function createSpecialty(
  input: SpecialtyInput,
): Promise<SpecialtySettings> {
  const { supabase } = await requireActor(["admin"]);
  const data = parseInput(specialtySchema, input);

  const { data: created, error } = await supabase
    .from("specialties")
    .insert({
      name: data.name,
      consultation_price: data.consultation_price,
      follow_up_price: data.follow_up_price,
      is_active: true,
    })
    .select(SPECIALTY_COLUMNS)
    .single<SpecialtySettings>();

  if (error) {
    throw toSpecialtyError(error);
  }

  return created;
}

/**
 * Updates the name and both prices.
 * is_active is changed only by disable_specialty.
 */
export async function updateSpecialty(
  input: SpecialtyUpdateInput,
): Promise<SpecialtySettings> {
  const { supabase } = await requireActor(["admin"]);
  const data = parseInput(specialtyUpdateSchema, input);

  const { data: updated, error } = await supabase
    .from("specialties")
    .update({
      name: data.name,
      consultation_price: data.consultation_price,
      follow_up_price: data.follow_up_price,
    })
    .eq("id", data.id)
    .select(SPECIALTY_COLUMNS)
    .maybeSingle<SpecialtySettings>();

  if (error) {
    throw toSpecialtyError(error);
  }

  if (!updated) {
    throw new AppError(
      "NOT_FOUND",
      "Specialty not found or unavailable for editing",
    );
  }

  return updated;
}

/**
 * Disables a specialty through the trusted RPC.
 * The RPC blocks the operation when upcoming appointments exist.
 */
export async function disableSpecialty(id: string): Promise<SpecialtySettings> {
  const { supabase } = await requireActor(["admin"]);
  const data = parseInput(specialtyIdSchema, { id });

  const { error } = await supabase.rpc("disable_specialty", {
    p_specialty_id: data.id,
  });

  if (error) {
    throw appErrorFromRpc(error);
  }

  const { data: updated, error: selectError } = await supabase
    .from("specialties")
    .select(SPECIALTY_COLUMNS)
    .eq("id", data.id)
    .maybeSingle<SpecialtySettings>();

  if (selectError) {
    throw appErrorFromRpc(selectError);
  }

  if (!updated) {
    throw new AppError("NOT_FOUND", "Specialty not found");
  }

  return updated;
}
