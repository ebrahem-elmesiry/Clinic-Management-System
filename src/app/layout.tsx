import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import Providers from "./providers/Providers";
import { AppointmentProvider } from "@/shared/context/AppointmentContext";
import { ClinicType } from "@/shared/types/appointment";

export const metadata: Metadata = {
  title: "HealthCare Clinic Management System",
  description:
    "A comprehensive clinic management system for appointments, patient records, prescriptions, and billing.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const clinicInfoS: ClinicType = {
    id: "clinic_id",
    name: "HealthCare Clinic",
    working_days: [6, 0, 1, 2, 3, 4],
    openingTime: "09:00",
    closingTime: "17:00",
    description: "description",
    phone: "01239482371",
    duration: "30",
    bufferTime: "10",
  };
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased">
        <AppointmentProvider clinicInfoS={clinicInfoS}>
          <Providers>{children}</Providers>
        </AppointmentProvider>
      </body>
    </html>
  );
}
