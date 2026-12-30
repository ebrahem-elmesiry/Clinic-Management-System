"use client";

import AppointmentTable from "@/shared/components/Tables/AppointmentTable";
import AppointmentHeader from "./AppointmentHeader";
import type { AppointmentListRecord } from "@/shared/types/appointment";
import type { CancellationReason } from "@/shared/validation/appointment";

interface AppointmentComponentProps {
  appointments: AppointmentListRecord[];
  onCancel: (
    appointmentId: string,
    reason?: CancellationReason,
  ) => Promise<boolean>;
  startAppointment: (id: string) => void;
}

export default function AppointmentComponent({
  appointments,
  onCancel,
  startAppointment,
}: AppointmentComponentProps) {
  return (
    <div className="w-full bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-slate-800 p-6">
      <div>
        <AppointmentHeader />

        <div className="overflow-x-auto overflow-y-hidden mt-6">
          <AppointmentTable
            startAppointment={startAppointment}
            onCancel={onCancel}
            appointments={appointments}
          />
        </div>
      </div>
    </div>
  );
}
