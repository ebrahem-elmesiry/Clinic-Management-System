import { requireActor } from "../auth";
import { appErrorFromRpc } from "../errors";
import {
  cancelAppointmentSchema,
  completeVisitSchema,
  createAppointmentSchema,
  parseInput,
  startAppointmentSchema,
  type CancelAppointmentInput,
  type CompleteVisitInput,
  type CreateAppointmentInput,
} from "../validation";

export type CompleteVisitResult = {
  visitId: string;
  followUpAppointmentId: string | null;
};

export async function createAppointment(
  input: CreateAppointmentInput,
): Promise<string> {
  const { supabase } = await requireActor(["patient"]);
  const data = parseInput(createAppointmentSchema, input);

  const { data: appointmentId, error } = await supabase.rpc(
    "create_appointment",
    {
      p_specialty_id: data.specialtyId,
      p_date: data.date,
      p_start_time: data.startTime,
      p_reason: data.reason ?? null,
    },
  );

  if (error) {
    throw appErrorFromRpc(error);
  }

  return appointmentId as string;
}

/**
 * Patient / Doctor / Admin cancels an appointment.
 * The row stays in the database with status = cancelled.
 */
export async function cancelAppointment(
  input: CancelAppointmentInput,
): Promise<void> {
  const { supabase } = await requireActor(["patient", "doctor", "admin"]);
  const data = parseInput(cancelAppointmentSchema, input);

  const { error } = await supabase.rpc("cancel_appointment", {
    p_appointment_id: data.appointmentId,
    p_reason: data.reason ?? null,
  });

  if (error) {
    throw appErrorFromRpc(error);
  }
}

export async function startAppointment(appointmentId: string): Promise<void> {
  const { supabase } = await requireActor(["doctor"]);
  const data = parseInput(startAppointmentSchema, { appointmentId });

  const { error } = await supabase.rpc("start_appointment", {
    p_appointment_id: data.appointmentId,
  });

  if (error) {
    throw appErrorFromRpc(error);
  }
}

/**
 * Doctor completes the visit in one transaction:
 * visit + vitals + medicine + optional follow-up + status update
 * + notifications. If any step fails, everything rolls back.
 */
export async function completeVisit(
  input: CompleteVisitInput,
): Promise<CompleteVisitResult> {
  const { supabase } = await requireActor(["doctor"]);
  const data = parseInput(completeVisitSchema, input);

  const vitals = data.vitals
    ? {
        temperature: data.vitals.temperature ?? null,
        blood_pressure: data.vitals.bloodPressure ?? null,
        blood_sugar: data.vitals.bloodSugar ?? null,
        weight: data.vitals.weight ?? null,
        blood_type: data.vitals.bloodType ?? null,
      }
    : null;

  const medicine =
    data.medicine?.map((item) => ({
      name: item.name,
      dosage: item.dosage,
      frequency: item.frequency,
      duration: item.duration,
      instructions: item.instructions ?? null,
    })) ?? null;

  const followUp = data.followUp
    ? {
        date: data.followUp.date,
        start_time: data.followUp.startTime,
        reason: data.followUp.reason ?? null,
      }
    : null;

  const { data: result, error } = await supabase.rpc("complete_visit", {
    p_appointment_id: data.appointmentId,
    p_diagnosis: data.diagnosis,
    p_doctor_notes: data.doctorNotes ?? null,
    p_vitals: vitals,
    p_medicine: medicine,
    p_follow_up: followUp,
  });

  if (error) {
    throw appErrorFromRpc(error);
  }

  const payload = result as {
    visit_id: string;
    follow_up_appointment_id: string | null;
  };

  return {
    visitId: payload.visit_id,
    followUpAppointmentId: payload.follow_up_appointment_id,
  };
}
