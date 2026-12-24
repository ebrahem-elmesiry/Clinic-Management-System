import * as z from "zod";
import { passwordSchema } from "@/shared/validations/password-validations";

const personNameSchema = z
  .string()
  .trim()
  .min(1, "Name is required")
  .max(100, "Name is too long")
  .regex(/^[\p{L}\p{M} .'-]+$/u, "Name contains invalid characters");

const emailSchema = z.email("Email must be a valid address").trim();

const localPhoneSchema = z
  .string()
  .trim()
  .regex(
    /^(010|011|012|015)\d{8}$/,
    "Phone must be 11 digits starting with 010, 011, 012 or 015",
  );

const dateOfBirthSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date of birth is required");

const genderSchema = z.enum(["male", "female"], {
  message: "Gender must be male or female",
});

const specialtyIdSchema = z.string().trim().min(1, "Select a specialty");

export const createDoctorFormSchema = z.object({
  firstName: personNameSchema,
  lastName: personNameSchema,
  email: emailSchema,
  password: passwordSchema,
  specialtyId: specialtyIdSchema,
});

export const updateDoctorFormSchema = createDoctorFormSchema.omit({
  password: true,
});

export const createPatientFormSchema = z.object({
  firstName: personNameSchema,
  lastName: personNameSchema,
  phone: localPhoneSchema,
  password: passwordSchema,
  dateOfBirth: dateOfBirthSchema,
  gender: genderSchema,
});

export const updatePatientFormSchema = createPatientFormSchema.omit({
  password: true,
});

/** Converts the stored +20... phone into the local 010... input format. */
export function toLocalPhone(phone: string): string {
  const trimmed = phone.trim();
  if (trimmed.startsWith("+20")) return `0${trimmed.slice(3)}`;
  if (trimmed.startsWith("20") && trimmed.length === 12) {
    return `0${trimmed.slice(2)}`;
  }
  return trimmed;
}

/** Splits a full name into first name and the rest. */
export function splitFullName(name: string): {
  firstName: string;
  lastName: string;
} {
  const trimmed = name.trim();
  const spaceIndex = trimmed.indexOf(" ");
  if (spaceIndex === -1) return { firstName: trimmed, lastName: "" };
  return {
    firstName: trimmed.slice(0, spaceIndex),
    lastName: trimmed.slice(spaceIndex + 1).trim(),
  };
}
