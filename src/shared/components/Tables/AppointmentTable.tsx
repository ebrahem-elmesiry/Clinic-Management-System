"use client";

import type { AppointmentTableSharedProps } from "@/shared/types/appointment";
import AppointmentTableHook from "@/shared/hooks/appointments/AppointmentTableHook";
import AppointmentRow from "./AppointmentRow";
import AdminCancelDialog from "./AdminCancelDialog";

export default function AppointmentTable({
  onCancel,
  startAppointment,
  startingId,
  appointments,
}: AppointmentTableSharedProps) {
  const {
    isAdmin,
    isDoctor,
    isPatient,
    actorId,
    cancelingId,
    adminTarget,
    adminReason,
    setAdminReason,
    handleCancelClick,
    handleStart,
    handleConfirmAdminCancel,
    handleCloseAdminDialog,
  } = AppointmentTableHook({ onCancel, startAppointment });

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-160">
          <thead className="bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
            <tr>
              <th className="px-6 py-4 text-left text-sm text-gray-600 dark:text-gray-400">
                Patient
              </th>
              <th className="px-6 py-4 text-left text-sm text-gray-600 dark:text-gray-400">
                Time
              </th>
              <th className="px-6 py-4 text-left text-sm text-gray-600 dark:text-gray-400">
                Doctor
              </th>
              <th className="px-6 py-4 text-left text-sm text-gray-600 dark:text-gray-400">
                Reason
              </th>
              <th className="px-6 py-4 text-left text-sm text-gray-600 dark:text-gray-400">
                Status
              </th>
              <th className="px-6 py-4 text-left text-sm text-gray-600 dark:text-gray-400">
                Date
              </th>
              <th className="px-6 py-4 text-left text-sm text-gray-600 dark:text-gray-400">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
            {appointments.length > 0 ? (
              appointments.map((appointment) => (
                <AppointmentRow
                  key={appointment.id}
                  appointment={appointment}
                  isAdmin={isAdmin}
                  isDoctor={isDoctor}
                  isPatient={isPatient}
                  actorId={actorId}
                  cancelingId={cancelingId}
                  startingId={startingId}
                  onCancelClick={handleCancelClick}
                  onStart={handleStart}
                />
              ))
            ) : (
              <tr>
                <td colSpan={7} className="text-center p-4 font-semibold">
                  No Appointments Found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {isAdmin && (
        <AdminCancelDialog
          open={adminTarget !== null}
          reason={adminReason}
          cancelingId={cancelingId}
          onReasonChange={setAdminReason}
          onClose={handleCloseAdminDialog}
          onConfirm={handleConfirmAdminCancel}
        />
      )}
    </div>
  );
}
