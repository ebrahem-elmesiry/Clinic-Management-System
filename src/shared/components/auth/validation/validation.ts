import z from "zod";

export const PHONE_REGEX = /^\+20(10|11|12|15)[0-9]{8}$/;

// Local Egyptian number, with optional leading 0 (used on login).
const LOGIN_PHONE_REGEX = /^0?(10|11|12|15)[0-9]{8}$/;

// Egyptian local number after the "+20" country code (e.g. 1012345678).
export const LOCAL_PHONE_REGEX = /^(10|11|12|15)[0-9]{8}$/;

export const phoneField = z
  .string()
  .trim()
  .regex(LOCAL_PHONE_REGEX, "Enter a valid phone number.");

export const identifierField = z
  .string()
  .trim()
  .min(1, "Email or phone is required.")
  .refine(
    (value) =>
      PHONE_REGEX.test(value) ||
      LOGIN_PHONE_REGEX.test(value) ||
      z.email().safeParse(value).success,
    "Enter a valid email or phone number.",
  );

export const passwordField = z
  .string()
  .min(8, "Password must be at least 8 characters.");

export const loginSchema = z.object({
  identifier: identifierField,
  password: passwordField,
});

export const signInInputSchema = loginSchema;

export const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters."),
  phone: phoneField,
  dateOfBirth: z
    .string()
    .min(1, "Date of birth is required.")
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date of birth is invalid."),
  gender: z.enum(["male", "female"]),
  password: passwordField,
});
