"use client";

import { Suspense } from "react";
import AppointmentFilter from "@/shared/components/Appointments/AppointmentFilter";
import PageTitleWithButton from "@/shared/components/page-title/PageTitleWithButton";
import AppointmentComponent from "@/shared/components/Appointments/AppointmentComponent";
import AppointmentHeaderAction from "@/shared/components/Appointments/AppointmentHeaderAction";
import type {
  AppointmentFilterSpecialty,
  AppointmentListRecord,
} from "@/shared/types/appointment";
import useAppointmentsPage from "@/shared/hooks/appointments/useAppointmentsPage";

interface AppointmentsPageProps {
  initialAppointments: AppointmentListRecord[];
  filterSpecialties?: AppointmentFilterSpecialty[];
}

export default function AppointmentsPage({
  initialAppointments,
  filterSpecialties = [],
}: AppointmentsPageProps) {
  const { appointments, startingId, handleCreated, handleCancel, handleStart } =
    useAppointmentsPage(initialAppointments);

  return (
    <div className="space-y-6">
      <PageTitleWithButton
        title="Appointments Management"
        subtitle="Schedule and manage appointments"
        action={
          <Suspense>
            <AppointmentHeaderAction onCreated={handleCreated} />
          </Suspense>
        }
      />
      <Suspense>
        <AppointmentFilter specialties={filterSpecialties} />
      </Suspense>

      <AppointmentComponent
        startAppointment={handleStart}
        startingId={startingId}
        appointments={appointments}
        onCancel={handleCancel}
      />
    </div>
  );
}
