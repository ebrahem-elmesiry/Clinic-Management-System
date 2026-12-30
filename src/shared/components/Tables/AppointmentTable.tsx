"use client";

import { useState } from "react";
import { format, isValid } from "date-fns";
import { Button } from "@/shared/components/ui/button";
import { Loader2, User } from "lucide-react";
import StatusBadge from "@/shared/components/Appointments/StatusBadge";
import type { AppointmentListRecord } from "@/shared/types/appointment";
import type { CancellationReason } from "@/shared/validation/appointment";
import { handleTime } from "@/shared/utils/handlers";
import { useAuth } from "@/providers/AuthProvider";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";

interface AppointmentTableProps {
  onCancel: (
    appointmentId: string,
    reason?: CancellationReason,
  ) => Promise<boolean>;
  appointments: AppointmentListRecord[];
  startAppointment: (id: string) => void;
}

const ADMIN_CANCEL_REASONS: {
  value: CancellationReason;
  label: string;
}[] = [
  { value: "PATIENT_NO_SHOW", label: "Patient did not attend" },
  { value: "DOCTOR_NO_SHOW", label: "Doctor did not attend" },
];

const CANCELLATION_REASON_LABELS: Record<string, string> = {
  PATIENT_CANNOT_ATTEND: "Patient cannot attend",
  PATIENT_NO_SHOW: "Patient did not attend",
  DOCTOR_NO_SHOW: "Doctor did not attend",
};

export default function AppointmentTable({
  onCancel,
  startAppointment,
  appointments,
}: AppointmentTableProps) {
  const { role, actor } = useAuth();
  const isAdmin = role === "admin";
  const isDoctor = role === "doctor";
  const isPatient = role === "patient";

  const [cancelingId, setCancelingId] = useState<string | null>(null);
  const [adminTarget, setAdminTarget] = useState<AppointmentListRecord | null>(
    null,
  );
  const [adminReason, setAdminReason] = useState<CancellationReason | "">("");

  async function cancelAppointment(
    appointmentId: string,
    reason?: CancellationReason,
  ) {
    setCancelingId(appointmentId);
    try {
      const success = await onCancel(appointmentId, reason);
      if (success) {
        setAdminTarget(null);
        setAdminReason("");
      }
    } finally {
      setCancelingId(null);
    }
  }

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
              appointments.map((appointment) => {
                const startTime = handleTime(appointment.start_time);
                const endTime = handleTime(appointment.end_time);
                const canStart =
                  isDoctor &&
                  (appointment.status === "confirmed" ||
                    appointment.status === "in_progress");
                const canCancel =
                  (isPatient && appointment.status === "confirmed") ||
                  ((isDoctor || isAdmin) &&
                    (appointment.status === "confirmed" ||
                      appointment.status === "in_progress"));
                const isRowCanceling = cancelingId === appointment.id;
                const isCancelled = appointment.status === "cancelled";
                const cancellationReasonLabel = appointment.cancellation_reason
                  ? (CANCELLATION_REASON_LABELS[
                      appointment.cancellation_reason
                    ] ?? appointment.cancellation_reason)
                  : null;
                const cancelledByLabel =
                  appointment.cancelled_by === actor.id
                    ? "You"
                    : appointment.cancelled_by_role === "patient"
                      ? "Patient"
                      : appointment.cancelled_by_role === "doctor"
                        ? "Doctor"
                        : appointment.cancelled_by_role === "admin"
                          ? "Admin"
                          : "Unknown";
                const cancelledAt = appointment.cancelled_at
                  ? new Date(appointment.cancelled_at)
                  : null;
                const formattedCancelledAt =
                  cancelledAt && isValid(cancelledAt)
                    ? format(cancelledAt, "MMM d, yyyy · h:mm a")
                    : null;

                return (
                  <tr
                    key={appointment.id}
                    className="hover:bg-gray-50 dark:hover:bg-gray-700/50"
                  >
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
                      {isCancelled ? (
                        <div className="text-sm text-gray-600 dark:text-gray-400">
                          <p className="font-medium">Appointment cancelled</p>
                          <p className="text-xs">
                            by {cancelledByLabel}
                            {formattedCancelledAt
                              ? ` · ${formattedCancelledAt}`
                              : ""}
                          </p>
                          {cancellationReasonLabel && (
                            <p className="text-xs">
                              Reason: {cancellationReasonLabel}
                            </p>
                          )}
                        </div>
                      ) : (
                      <div className="flex items-center gap-2">
                        {canStart && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={isRowCanceling}
                            onClick={() => startAppointment(appointment.id)}
                          >
                            Start Visit
                          </Button>
                        )}
                        {canCancel && (
                          <Button
                            variant="outline-danger"
                            size="sm"
                            disabled={Boolean(cancelingId)}
                            onClick={() => {
                              if (isAdmin) {
                                setAdminTarget(appointment);
                                setAdminReason("");
                              } else {
                                void cancelAppointment(appointment.id);
                              }
                            }}
                          >
                            {isRowCanceling ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Cancelling...
                              </>
                            ) : (
                              "Cancel"
                            )}
                          </Button>
                        )}
                      </div>
                      )}
                    </td>
                  </tr>
                );
              })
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
        <Dialog
          open={adminTarget !== null}
          onOpenChange={(open) => {
            if (!open && cancelingId) return;
            if (!open) {
              setAdminTarget(null);
              setAdminReason("");
            }
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Cancel Appointment</DialogTitle>
            </DialogHeader>
            <div className="space-y-2">
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Select the cancellation reason.
              </p>
              <Select
                value={adminReason || undefined}
                onValueChange={(value) =>
                  setAdminReason(value as CancellationReason)
                }
                disabled={Boolean(cancelingId)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Choose reason" />
                </SelectTrigger>
                <SelectContent>
                  {ADMIN_CANCEL_REASONS.map((reason) => (
                    <SelectItem key={reason.value} value={reason.value}>
                      {reason.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={Boolean(cancelingId)}
                onClick={() => {
                  setAdminTarget(null);
                  setAdminReason("");
                }}
              >
                Keep Appointment
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={!adminReason || Boolean(cancelingId)}
                onClick={() => {
                  if (!adminTarget || !adminReason || cancelingId) return;
                  void cancelAppointment(adminTarget.id, adminReason);
                }}
              >
                {cancelingId ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Cancelling...
                  </>
                ) : (
                  "Cancel Appointment"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
