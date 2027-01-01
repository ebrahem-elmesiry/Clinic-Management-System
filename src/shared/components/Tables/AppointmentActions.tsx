"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import type { AppointmentListRecord } from "@/shared/types/appointment";
import CancelledAppointmentInfo from "./CancelledAppointmentInfo";

interface AppointmentActionsProps {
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

export default function AppointmentActions({
  appointment,
  isAdmin,
  isDoctor,
  isPatient,
  actorId,
  cancelingId,
  startingId,
  onCancelClick,
  onStart,
}: AppointmentActionsProps) {
  const isCancelled = appointment.status === "cancelled";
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
  const isRowStarting = startingId === appointment.id;
  const startLabel =
    appointment.status === "in_progress" ? "Continue Visit" : "Start Visit";

  if (isCancelled) {
    return (
      <CancelledAppointmentInfo appointment={appointment} actorId={actorId} />
    );
  }

  return (
    <div className="flex items-center gap-2">
      {canStart && (
        <Button
          variant="outline"
          size="sm"
          disabled={isRowCanceling || Boolean(startingId)}
          onClick={() => onStart(appointment.id)}
        >
          {isRowStarting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Starting...
            </>
          ) : (
            startLabel
          )}
        </Button>
      )}
      {canCancel && (
        <Button
          variant="outline-danger"
          size="sm"
          disabled={Boolean(cancelingId) || Boolean(startingId)}
          onClick={() => onCancelClick(appointment)}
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
  );
}
