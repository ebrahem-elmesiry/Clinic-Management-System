"use client";

import { User } from "lucide-react";
import StatusBadge from "@/shared/components/Appointments/StatusBadge";
import { handleTime } from "@/shared/utils/handlers";
import type { AppointmentListRecord } from "@/shared/types/appointment";
import AppointmentActions from "./AppointmentActions";

interface AppointmentRowProps {
  appointment: AppointmentListRecord;
  isAdmin: boolean;
  isDoctor: boolean;
  isPatient: boolean;
  actorId: string;
  cancelingId: string | null;
  startingId: string | null;
  onCancelClick: (appointment: AppointmentListRecord) => void;
  onStart: (appointmentId: string) => void;
}

export default function AppointmentRow({
  appointment,
  isAdmin,
  isDoctor,
  isPatient,
  actorId,
  cancelingId,
  startingId,
  onCancelClick,
  onStart,
}: AppointmentRowProps) {
  const startTime = handleTime(appointment.start_time);
  const endTime = handleTime(appointment.end_time);

  return (
    <tr className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
      <td className="px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-linear-to-br from-blue-500 to-teal-500 rounded-full flex items-center justify-center">
            <User className="w-4 h-4 text-white" />
          </div>
          <span className="text-sm text-gray-900 dark:text-gray-100">
            {appointment.patient_name || "Unknown patient"}
          </span>
        </div>
      </td>
      <td className="px-6 py-4">
        <div className="flex items-center gap-2 text-sm text-gray-900 dark:text-gray-100">
          {startTime} to {endTime}
        </div>
      </td>

      <td className="px-6 py-4 text-sm text-gray-900 dark:text-gray-100">
        {appointment.doctor_name}
      </td>

      <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
        {appointment.reason ?? "—"}
      </td>

      <td className="px-6 py-4">
        <StatusBadge status={appointment.status} />
      </td>

      <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
        {appointment.date}
      </td>

      <td className="px-6 py-4">
        <AppointmentActions
          appointment={appointment}
          isAdmin={isAdmin}
          isDoctor={isDoctor}
          isPatient={isPatient}
          actorId={actorId}
          cancelingId={cancelingId}
          startingId={startingId}
          onCancelClick={onCancelClick}
          onStart={onStart}
        />
      </td>
    </tr>
  );
}
