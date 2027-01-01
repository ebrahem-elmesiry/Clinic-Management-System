"use client";

import AppointmentTable from "@/shared/components/Tables/AppointmentTable";
import AppointmentHeader from "./AppointmentHeader";
import type { AppointmentTableSharedProps } from "@/shared/types/appointment";

export default function AppointmentComponent({
  appointments,
  onCancel,
  startAppointment,
  startingId,
}: AppointmentTableSharedProps) {
  return (
    <div className="w-full bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-slate-800 p-6">
      <div>
        <AppointmentHeader />

        <div className="overflow-x-auto overflow-y-hidden mt-6">
          <AppointmentTable
            startAppointment={startAppointment}
            startingId={startingId}
            onCancel={onCancel}
            appointments={appointments}
          />
        </div>
      </div>
    </div>
  );
}
