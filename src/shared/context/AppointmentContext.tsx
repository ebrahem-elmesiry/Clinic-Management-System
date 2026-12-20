"use client";

import {
  createContext,
  useContext,
  ReactNode,
  useState,
  Dispatch,
  SetStateAction,
} from "react";
import { Appointment } from "../types/appointment";
import type { ClinicSettings } from "@/role/admin/validations/settings/validation";
import { doctorsWithSpecialty } from "@/role/admin/constants/clinicInfo";
import { SpecialtyPrice } from "@/role/admin/types/doctorFees";

const clinicInfo: ClinicSettings = {
  id: "55555555-5555-5555-5555-555555555555",
  name: "HealthCare Clinic",
  description: "General clinic for appointments and follow-ups.",
  phone: "01239482371",
  address: "12 Nile Street, Cairo",
  working_days: [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
  ],
  opening_time: "09:00",
  closing_time: "17:00",
  duration: 30,
  buffer_time: 10,
  timezone: "Africa/Cairo",
};

interface AppointmentContextType {
  appointmentsDB: Appointment[];
  setAppointmentsDB: Dispatch<SetStateAction<Appointment[]>>;
  clinicInfo: ClinicSettings;
  doctorFees: SpecialtyPrice[];
  setDoctorFees: Dispatch<SetStateAction<SpecialtyPrice[]>>;
}

const AppointmentContext = createContext<AppointmentContextType | undefined>(
  undefined,
);

export const AppointmentProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const [appointmentsDB, setAppointmentsDB] = useState<Appointment[]>([]);
  const [doctorFees, setDoctorFees] =
    useState<SpecialtyPrice[]>(doctorsWithSpecialty);
  return (
    <AppointmentContext.Provider
      value={{
        appointmentsDB,
        setAppointmentsDB,
        clinicInfo,
        doctorFees,
        setDoctorFees,
      }}
    >
      {children}
    </AppointmentContext.Provider>
  );
};

export const useAppointmentContext = () => {
  const context = useContext(AppointmentContext);

  if (!context) {
    throw new Error(
      "useAppointmentContext must be used within AppointmentProvider",
    );
  }

  return context;
};
