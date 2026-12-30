import { requireActor } from "../auth";
import { appErrorFromRpc } from "../errors";
import { parseInput } from "../validation";
import {
  disableMedicineSchema,
  replaceMedicineSchema,
  type ReplaceMedicineInput,
} from "@/shared/validation/appointment";

/**
 * Replace = disable the old version + insert a new active version.
 * No row is deleted and the old version is never reactivated.
 */
export async function replaceMedicine(
  input: ReplaceMedicineInput,
): Promise<string> {
  const { supabase } = await requireActor(["doctor"]);
  const data = parseInput(replaceMedicineSchema, input);

  const { data: newMedicineId, error } = await supabase.rpc(
    "replace_medicine",
    {
      p_medicine_id: data.medicineId,
      p_name: data.name,
      p_dosage: data.dosage,
      p_frequency: data.frequency,
      p_duration: data.duration,
      p_instructions: data.instructions ?? null,
    },
  );

  if (error) {
    throw appErrorFromRpc(error);
  }

  return newMedicineId as string;
}

/**
 * Disable = stop the medicine logically.
 * The patient stops seeing it; the row remains for history.
 */
export async function disableMedicine(medicineId: string): Promise<void> {
  const { supabase } = await requireActor(["doctor"]);
  const data = parseInput(disableMedicineSchema, { medicineId });

  const { error } = await supabase.rpc("disable_medicine", {
    p_medicine_id: data.medicineId,
  });

  if (error) {
    throw appErrorFromRpc(error);
  }
}
