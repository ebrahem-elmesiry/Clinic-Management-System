"use client";

import { format, isValid } from "date-fns";
import type { AppointmentListRecord } from "@/shared/types/appointment";

const CANCELLATION_REASON_LABELS: Record<string, string> = {
  PATIENT_CANNOT_ATTEND: "Patient cannot attend",
  PATIENT_NO_SHOW: "Patient did not attend",
  DOCTOR_NO_SHOW: "Doctor did not attend",
};

interface CancelledAppointmentInfoProps {
  appointment: AppointmentListRecord;
  actorId: string;
}

export default function CancelledAppointmentInfo({
  appointment,
  actorId,
}: CancelledAppointmentInfoProps) {
  const cancellationReasonLabel = appointment.cancellation_reason
    ? (CANCELLATION_REASON_LABELS[appointment.cancellation_reason] ??
      appointment.cancellation_reason)
    : null;
  const cancelledByLabel =
    appointment.cancelled_by === actorId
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
    <div className="text-sm text-gray-600 dark:text-gray-400">
      <p className="font-medium">Appointment cancelled</p>
      <p className="text-xs">
        by {cancelledByLabel}
        {formattedCancelledAt ? ` · ${formattedCancelledAt}` : ""}
      </p>
      {cancellationReasonLabel && (
        <p className="text-xs">Reason: {cancellationReasonLabel}</p>
      )}
    </div>
  );
}
