import type {
  AppointmentListStatus,
  CancellationReason,
  CreateAppointmentInput,
} from "@/shared/validation/appointment";
import type { UserRole } from "./Roletype";

export interface Specialty {
  id: string;
  name: string;
  doctor_id: string;
  price: number;
}

export type BookedTimeRange = {
  start_time: string;
  end_time: string;
};

export type AppointmentFilterSpecialty = {
  id: string;
  name: string;
};

export type PatientBookingSpecialty = {
  id: string;
  name: string;
  doctorName: string;
  consultationPrice: number;
};

export interface Doctor {
  id: string;
  name: string;
  email: string;
  phone: string;
  specialty_id: string;
  specialty_name: string;
}

export interface Patient {
  id: string;
  name: string;
  age: number;
  gender: "Male" | "Female";
}

export interface Appointment extends BookedTimeRange {
  id: string;
  date: string;
  status: AppointmentListStatus;
  reason: string;
  patient: Patient;
  doctor: Doctor;
  clinic_id: string;
}

export interface AppointmentListRecord
  extends BookedTimeRange, CreateAppointmentInput {
  id: string;
  patient_id: string;
  doctor_id: string;
  type: "regular" | "follow_up";
  status: AppointmentListStatus;
  appointment_price: number;
  cancellation_reason: string | null;
  cancelled_by: string | null;
  cancelled_at: string | null;
  cancelled_by_role: UserRole | null;
  parent_appointment_id: string | null;
  created_at: string;
  patient_name: string;
  doctor_name: string;
  specialty_name: string;
}

export interface AppointmentTableSharedProps {
  appointments: AppointmentListRecord[];
  onCancel: (
    appointmentId: string,
    reason?: CancellationReason,
  ) => Promise<boolean>;
  startAppointment: (id: string) => void | Promise<void>;
  startingId: string | null;
}


