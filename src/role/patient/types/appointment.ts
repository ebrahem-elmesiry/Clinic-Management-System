import { ClinicSettings } from "@/role/admin/validations/settings/validation";
import { FollowUpAppointment } from "@/role/doctor/types/type";
import { Appointment } from "@/shared/types/appointment";
import { Dispatch, SetStateAction } from "react";

export interface UseAddNewAppointmentProps {
  isFollowUp?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  prefill?: {
    patientName: string;
    specialtyId: string;
    appointmentType: string;
  };
  onSchedule?: (data: FollowUpAppointment) => void;
  clinicInfo: ClinicSettings;
  setAppointmentsDB: Dispatch<SetStateAction<Appointment[]>>;
}

export interface ScheduleData {
  date: string;
  time: string | null;
  specialty_id: string;
}

export interface AppointmentDetails {
  patientName: string;
  type: string;
  notes: string;
}
