import { doctors } from "@/shared/constants/appointments";
import { SpecialtyPrice } from "../types/doctorFees";
import type { WorkingDay } from "../validations/settings/validation";

// Lowercase English names stored in clinic.working_days.
export const WORKING_DAYS: { label: string; value: WorkingDay }[] = [
  { label: "Sunday", value: "sunday" },
  { label: "Monday", value: "monday" },
  { label: "Tuesday", value: "tuesday" },
  { label: "Wednesday", value: "wednesday" },
  { label: "Thursday", value: "thursday" },
  { label: "Friday", value: "friday" },
  { label: "Saturday", value: "saturday" },
];

export const WEEK_DAY_NAMES: WorkingDay[] = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

export const doctorsWithSpecialty: SpecialtyPrice[] = [
  {
    id: "1",
    specialty_id: doctors[2].specialty_id,
    doctor_name: doctors[2].name,
    price: 150,
  },
  {
    id: "2",
    specialty_id: doctors[1].specialty_id,
    doctor_name: doctors[1].name,
    price: 150,
  },
  {
    id: "3",
    specialty_id: doctors[0].specialty_id,
    doctor_name: doctors[0].name,
    price: 150,
  },
];

export const DURATION_OPTIONS = [
  { value: "15", label: "15 minutes" },
  { value: "30", label: "30 minutes" },
  { value: "45", label: "45 minutes" },
  { value: "60", label: "60 minutes" },
];

export const BUFFER_TIME_OPTIONS = [
  { value: "0", label: "No buffer" },
  { value: "5", label: "5 minutes" },
  { value: "10", label: "10 minutes" },
  { value: "15", label: "15 minutes" },
];
