import { z } from "zod";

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

// ------------------------------------------------------------
// Accounts
// ------------------------------------------------------------

const patientSchema = z.object({
  name: nameSchema,
  phone: phoneSchema,
  dateOfBirth: dateSchema,
  gender: z.enum(["male", "female"], {
    message: "Gender must be male or female",
  }),
});

export const createPatientSchema = patientSchema.extend({
  password: passwordSchema,
});

export const updatePatientSchema = patientSchema.extend({
  profileId: uuidSchema,
});

const doctorSchema = z.object({
  name: nameSchema,
  email: z.email("Invalid email address").trim(),
  specialtyId: uuidSchema,
});

export const createDoctorSchema = doctorSchema.extend({
  password: passwordSchema,
});

export const updateDoctorSchema = doctorSchema.extend({
  profileId: uuidSchema,
});

export const disableAccountSchema = z.object({
  profileId: uuidSchema,
});

export const getDoctorSpecialtyOptionsSchema = z.object({
  profileId: uuidSchema.optional().nullable(),
});

export type CreatePatientInput = z.input<typeof createPatientSchema>;
export type CreateDoctorInput = z.input<typeof createDoctorSchema>;
export type UpdateDoctorInput = z.input<typeof updateDoctorSchema>;
export type UpdatePatientInput = z.input<typeof updatePatientSchema>;
