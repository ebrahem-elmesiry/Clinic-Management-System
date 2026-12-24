import { z } from "zod";
import { AppError } from "./errors";

const nameSchema = z
  .string()
  .trim()
  .min(1, "Name is required")
  .max(100, "Name is too long");

const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password is too long");

const uuidSchema = z.uuid("Invalid id");

export const PHONE_REGEX = /^\+20(10|11|12|15)[0-9]{8}$/;
// Local Egyptian number, with optional leading 0 (e.g. 1012345678 / 01012345678).
const LOCAL_PHONE_REGEX = /^0?(10|11|12|15)[0-9]{8}$/;

/** Returns the full +20 phone when the input is a phone number, otherwise null. */
export function normalizePhone(value: string): string | null {
  const phone = value.trim();
  if (PHONE_REGEX.test(phone)) return phone;
  if (LOCAL_PHONE_REGEX.test(phone)) {
    return `+20${phone.replace(/^0/, "")}`;
  }
  return null;
}
const phoneSchema = z
  .string()
  .trim()
  .regex(PHONE_REGEX, "Enter a valid phone number");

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
// Accounts
// ------------------------------------------------------------

export const createPatientSchema = z.object({
  name: nameSchema,
  phone: phoneSchema,
  password: passwordSchema,
  dateOfBirth: dateSchema,
  gender: z.enum(["male", "female"], {
    message: "Gender must be male or female",
  }),
});

export const createDoctorSchema = z.object({
  name: nameSchema,
  email: z.email("Invalid email address").trim(),
  password: passwordSchema,
  specialtyId: uuidSchema,
});

export const updateDoctorSchema = z.object({
  profileId: uuidSchema,
  name: nameSchema,
  email: z.email("Invalid email address").trim(),
  specialtyId: uuidSchema,
});

export const updatePatientSchema = z.object({
  profileId: uuidSchema,
  name: nameSchema,
  phone: phoneSchema,
  dateOfBirth: dateSchema,
  gender: z.enum(["male", "female"], {
    message: "Gender must be male or female",
  }),
});

export const disableAccountSchema = z.object({
  profileId: uuidSchema,
});

export const getAvailableSpecialtiesSchema = z.object({
  profileId: uuidSchema.optional().nullable(),
});

// ------------------------------------------------------------
// Appointments
// ------------------------------------------------------------

export const createAppointmentSchema = z.object({
  specialtyId: uuidSchema,
  date: dateSchema,
  startTime: timeSchema,
  reason: z
    .string()
    .trim()
    .max(500, "Reason is too long")
    .optional()
    .nullable(),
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
  startTime: timeSchema,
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

export const replaceMedicineSchema = z.object({
  medicineId: uuidSchema,
  name: z.string().trim().min(1, "Medicine name is required").max(200),
  dosage: z.string().trim().min(1, "Dosage is required").max(100),
  frequency: z.string().trim().min(1, "Frequency is required").max(100),
  duration: z.string().trim().min(1, "Duration is required").max(100),
  instructions: z.string().trim().max(500).optional().nullable(),
});

export const disableMedicineSchema = z.object({
  medicineId: uuidSchema,
});

// ------------------------------------------------------------
// Helpers
// ------------------------------------------------------------

export function parseInput<S extends z.ZodType>(
  schema: S,
  input: unknown,
): z.infer<S> {
  const result = schema.safeParse(input);

  if (!result.success) {
    throw new AppError(
      "INVALID_INPUT",
      result.error.issues[0]?.message ?? "Invalid input",
      { details: result.error.flatten() },
    );
  }

  return result.data;
}

export type CreatePatientInput = z.input<typeof createPatientSchema>;
export type CreateDoctorInput = z.input<typeof createDoctorSchema>;
export type UpdateDoctorInput = z.input<typeof updateDoctorSchema>;
export type UpdatePatientInput = z.input<typeof updatePatientSchema>;
export type CreateAppointmentInput = z.input<typeof createAppointmentSchema>;
export type CancelAppointmentInput = z.input<typeof cancelAppointmentSchema>;
export type CompleteVisitInput = z.input<typeof completeVisitSchema>;
export type ReplaceMedicineInput = z.input<typeof replaceMedicineSchema>;
