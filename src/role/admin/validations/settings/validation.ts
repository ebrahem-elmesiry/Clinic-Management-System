import * as z from "zod";
import { passwordSchema } from "@/shared/validations/password-validations";

export const nameRegex = /^[A-Za-z]+(?: [A-Za-z]+)*$/;

export const patientSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(3, "First name must be at least 3 characters")
    .regex(
      nameRegex,
      "First name must not contain special characters or numbers",
    ),
  lastName: z
    .string()
    .trim()
    .min(3, "Last name must be at least 3 characters")
    .regex(
      nameRegex,
      "Last name must not contain special characters or numbers",
    ),
  bloodGroup: z
    .string()
    .trim()
    .min(1, "Blood group is required")
    .refine(
      (val) => ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].includes(val),
      "Blood group must be one of A+, A-, B+, B-, AB+, AB-, O+, O-",
    ),
  birthDay: z.string().trim().min(1, "Birth date is required"),
  gender: z.enum(["Male", "Female"], {
    error: "Gender must be Male or Female",
  }),
  phone: z
    .string()
    .trim()
    .min(1, "Phone is required")
    .regex(
      /^(010|011|012|015)\d{8}$/,
      "Phone must be 11 digits starting with 010, 011, 012 or 015",
    ),
  address: z
    .string()
    .trim()
    .min(1, "Address is required")
    .min(3, "Address must be at least 3 characters"),
});

export type FormData = z.infer<typeof patientSchema>;

export const adminUserSchemaEdit = z.object({
  firstName: z
    .string()
    .trim()
    .min(3, "First name must be at least 3 characters")
    .regex(
      nameRegex,
      "First name must not contain special characters or numbers",
    ),
  lastName: z
    .string()
    .trim()
    .min(3, "Last name must be at least 3 characters")
    .regex(
      nameRegex,
      "Last name must not contain special characters or numbers",
    ),
  email: z
    .email("Email must be a valid address")
    .trim()
    .min(1, "Email is required"),
});

export const adminUserSchema = adminUserSchemaEdit.extend({
  password: passwordSchema,
});

export type AdminUserFormData = z.infer<typeof adminUserSchema>;

// ------------------------------------------------------------
// Clinic settings (matches the database CHECK constraints)
// Shared by the admin form and the server operations.
// ------------------------------------------------------------

const clinicTimeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const workingDaySchema = z.enum([
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
]);

export const clinicSettingsSchema = z
  .object({
    // The seeded clinic row uses a non-RFC UUID (55555555-...), so use guid()
    // which accepts any 8-4-4-4-12 hex id.
    id: z.guid("Invalid id"),
    name: z
      .string()
      .trim()
      .min(1, "Clinic name is required")
      .max(200, "Clinic name is too long"),
    description: z
      .string()
      .trim()
      .min(1, "Description is required")
      .max(2000, "Description is too long"),
    phone: z
      .string()
      .trim()
      .min(1, "Phone is required")
      .max(30, "Phone is too long"),
    address: z
      .string()
      .trim()
      .min(1, "Address is required")
      .max(300, "Address is too long"),
    working_days: z
      .array(workingDaySchema)
      .min(1, "At least one working day is required"),
    opening_time: z
      .string()
      .trim()
      .regex(clinicTimeRegex, "Opening time must use the format HH:MM"),
    closing_time: z
      .string()
      .trim()
      .regex(clinicTimeRegex, "Closing time must use the format HH:MM"),
    duration: z
      .number()
      .int("Duration must be a whole number")
      .min(1, "Duration must be greater than 0"),
    buffer_time: z
      .number()
      .int("Buffer time must be a whole number")
      .min(0, "Buffer time cannot be negative"),
    timezone: z.string(),
  })
  .refine((data) => data.opening_time < data.closing_time, {
    message: "Closing time must be after opening time",
    path: ["closing_time"],
  });

export type WorkingDay = z.infer<typeof workingDaySchema>;
export type ClinicSettings = z.infer<typeof clinicSettingsSchema>;

// ------------------------------------------------------------
// Specialties (matches the database CHECK constraints)
// Shared by the admin form and the server operations.
// ------------------------------------------------------------

export const specialtySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Specialty name is required")
    .max(100, "Specialty name is too long"),
  consultation_price: z
    .number()
    .int("Consultation fee must be a whole number")
    .min(10, "Consultation fee must be at least 10"),
  follow_up_price: z
    .number()
    .int("Follow-up fee must be a whole number")
    .min(10, "Follow-up fee must be at least 10"),
});

export const specialtyUpdateSchema = specialtySchema.extend({
  id: z.guid("Invalid id"),
});

export const specialtyIdSchema = z.object({
  id: z.guid("Invalid id"),
});

export type SpecialtyInput = z.infer<typeof specialtySchema>;
export type SpecialtyUpdateInput = z.infer<typeof specialtyUpdateSchema>;
export type SpecialtySettings = SpecialtyUpdateInput & { is_active: boolean };
