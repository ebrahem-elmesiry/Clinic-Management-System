import { requireActor } from "../auth";
import { AppError, appErrorFromRpc } from "../errors";
import { parseInput } from "../validation";
import {
  cancelAppointmentSchema,
  completeVisitSchema,
  createAppointmentSchema,
  getAppointmentsSchema,
  getBookedTimesSchema,
  startAppointmentSchema,
  type CancelAppointmentInput,
  type CompleteVisitInput,
  type CreateAppointmentInput,
  type GetAppointmentsInput,
  type GetBookedTimesInput,
} from "@/shared/validation/appointment";
import type {
  AppointmentFilterSpecialty,
  AppointmentListRecord,
  BookedTimeRange,
  PatientBookingSpecialty,
} from "@/shared/types/appointment";

export type CompleteVisitResult = {
  visitId: string;
  followUpAppointmentId: string | null;
};

function toHourMinute(value: string): string {
  return value.slice(0, 5);
}

function parseAppointmentRecord(value: unknown): AppointmentListRecord {
  if (!value || typeof value !== "object") {
    throw new AppError("UNKNOWN", "Could not load the appointment");
  }

  const row = value as AppointmentListRecord;

  return {
    ...row,
    start_time: toHourMinute(row.start_time),
    end_time: toHourMinute(row.end_time),
  };
}

/**
 * Specialties shown in the appointments filter.
 * Admin gets all specialties; Patient gets only specialties used in
 * their own appointments. Role scope is enforced in the RPC.
 */
export async function getAppointmentFilterSpecialties(): Promise<
  AppointmentFilterSpecialty[]
> {
  const { supabase } = await requireActor(["admin", "patient"]);

  const { data, error } = await supabase.rpc(
    "get_appointment_filter_specialties",
  );

  if (error) {
    throw appErrorFromRpc(error);
  }

  return (Array.isArray(data) ? data : []) as AppointmentFilterSpecialty[];
}

/**
 * Active specialties with an active doctor for the patient booking dialog.
 */
export async function getPatientBookingSpecialties(): Promise<
  PatientBookingSpecialty[]
> {
  const { supabase } = await requireActor(["patient"]);

  const { data, error } = await supabase.rpc(
    "get_patient_booking_specialties",
  );

  if (error) {
    throw appErrorFromRpc(error);
  }

  return (Array.isArray(data) ? data : []) as PatientBookingSpecialty[];
}

/**
 * Patient blocked start-time ranges for booking.
 * Each range is the conflict interval after applying duration + buffer.
 * The range bounds are exclusive: start > start_time and start < end_time.
 */
export async function getBookedTimes(
  input: GetBookedTimesInput,
): Promise<BookedTimeRange[]> {
  const { supabase } = await requireActor(["patient"]);
  const data = parseInput(getBookedTimesSchema, input);

  const { data: ranges, error } = await supabase.rpc("get_booked_times", {
    p_specialty_id: data.specialty_id,
    p_date: data.date,
  });

  if (error) {
    throw appErrorFromRpc(error);
  }

  return ((ranges ?? []) as BookedTimeRange[]).map((range) => ({
    start_time: toHourMinute(range.start_time),
    end_time: toHourMinute(range.end_time),
  }));
}

/**
 * Lists appointments for the current actor.
 * Scope is enforced in the RPC:
 * Patient own / Doctor assigned / Admin all.
 * Filters: required month (YYYY-MM), optional status, search on
 * patient/doctor name (plus specialty name except Doctor), and
 * specialtyId (applied to Patient and Admin; ignored for Doctor).
 */
export async function getAppointments(
  input: GetAppointmentsInput,
): Promise<AppointmentListRecord[]> {
  const { supabase } = await requireActor(["patient", "doctor", "admin"]);
  const data = parseInput(getAppointmentsSchema, input);

  const { data: rows, error } = await supabase.rpc("get_appointments", {
    p_month: data.month,
    p_status: data.status ?? null,
    p_specialty_id: data.specialtyId ?? null,
    p_search: data.search ?? null,
  });

  if (error) {
    throw appErrorFromRpc(error);
  }

  return ((rows ?? []) as AppointmentListRecord[]).map(parseAppointmentRecord);
}

export async function createAppointment(
  input: CreateAppointmentInput,
): Promise<AppointmentListRecord> {
  const { supabase } = await requireActor(["patient"]);
  const data = parseInput(createAppointmentSchema, input);

  const { data: appointment, error } = await supabase.rpc(
    "create_appointment",
    {
      p_specialty_id: data.specialty_id,
      p_date: data.date,
      p_start_time: data.start_time,
      p_reason: data.reason ?? null,
    },
  );

  if (error) {
    throw appErrorFromRpc(error);
  }

  return parseAppointmentRecord(appointment);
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
        start_time: data.followUp.start_time,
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
