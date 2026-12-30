import { z } from "zod";

const uuidSchema = z.uuid("Invalid id");

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use the format YYYY-MM-DD");

const timeSchema = z
  .string()
  .regex(
    /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/,
    "Time must use the format HH:MM",
  );

// ------------------------------------------------------------
// Appointments
// ------------------------------------------------------------

export const createAppointmentSchema = z.object({
  specialty_id: uuidSchema,
  date: dateSchema,
  start_time: timeSchema,
  reason: z.string().trim().max(500, "Reason is too long").nullable(),
});

export const getBookedTimesSchema = createAppointmentSchema.pick({
  specialty_id: true,
  date: true,
});

const appointmentStatusFilterSchema = z.enum([
  "confirmed",
  "in_progress",
  "completed",
  "cancelled",
  "all",
]);

export const getAppointmentsSchema = z.object({
  month: z
    .string()
    .trim()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Month must use the format YYYY-MM"),
  status: appointmentStatusFilterSchema.optional().nullable(),
  specialtyId: uuidSchema.optional().nullable(),
  search: z.string().trim().optional().nullable(),
});

const cancellationReasonSchema = z.enum([
  "PATIENT_CANNOT_ATTEND",
  "PATIENT_NO_SHOW",
  "DOCTOR_NO_SHOW",
]);

export const cancelAppointmentSchema = z.object({
  appointmentId: uuidSchema,
  reason: cancellationReasonSchema.optional().nullable(),
});

const numericLike = z
  .union([
    z.number(),
    z
      .string()
      .trim()
      .regex(/^\d+(\.\d+)?$/, "Must be a valid number"),
  ])
  .optional()
  .nullable();

export const vitalsSchema = z.object({
  temperature: numericLike,
  bloodPressure: z.string().trim().optional().nullable(),
  bloodSugar: numericLike,
  weight: numericLike,
  bloodType: z
    .enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"])
    .optional()
    .nullable(),
});

export const medicineItemSchema = z.object({
  name: z.string().trim().min(1, "Medicine name is required").max(200),
  dosage: z.string().trim().min(1, "Dosage is required").max(100),
  frequency: z.string().trim().min(1, "Frequency is required").max(100),
  duration: z.string().trim().min(1, "Duration is required").max(100),
  instructions: z.string().trim().max(500).optional().nullable(),
});

export const followUpSchema = z.object({
  date: dateSchema,
  start_time: timeSchema,
  reason: z.string().trim().max(500).optional().nullable(),
});

export const startAppointmentSchema = z.object({
  appointmentId: uuidSchema,
});

export const completeVisitSchema = z.object({
  appointmentId: uuidSchema,
  diagnosis: z
    .string()
    .trim()
    .min(1, "Diagnosis is required")
    .max(2000, "Diagnosis is too long"),
  doctorNotes: z.string().trim().max(5000).optional().nullable(),
  vitals: vitalsSchema.optional().nullable(),
  medicine: z.array(medicineItemSchema).max(50).optional().nullable(),
  followUp: followUpSchema.optional().nullable(),
});

// ------------------------------------------------------------
// Medicine
// ------------------------------------------------------------

export const replaceMedicineSchema = medicineItemSchema.extend({
  medicineId: uuidSchema,
});

export const disableMedicineSchema = z.object({
  medicineId: uuidSchema,
});

export type CancellationReason = z.input<typeof cancellationReasonSchema>;
export type CreateAppointmentInput = z.input<typeof createAppointmentSchema>;
export type GetBookedTimesInput = z.input<typeof getBookedTimesSchema>;
export type GetAppointmentsInput = z.input<typeof getAppointmentsSchema>;
export type CancelAppointmentInput = z.input<typeof cancelAppointmentSchema>;
export type CompleteVisitInput = z.input<typeof completeVisitSchema>;
export type ReplaceMedicineInput = z.input<typeof replaceMedicineSchema>;
export type AppointmentListStatus = Exclude<
  z.input<typeof appointmentStatusFilterSchema>,
  "all"
>;
