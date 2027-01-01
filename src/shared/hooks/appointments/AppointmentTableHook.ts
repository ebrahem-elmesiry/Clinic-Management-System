"use client";

import { useState } from "react";
import { useAuth } from "@/providers/AuthProvider";
import type {
  AppointmentListRecord,
  AppointmentTableSharedProps,
} from "@/shared/types/appointment";
import type { CancellationReason } from "@/shared/validation/appointment";

type AppointmentTableHookProps = Pick<
  AppointmentTableSharedProps,
  "onCancel" | "startAppointment"
>;

export default function AppointmentTableHook({
  onCancel,
  startAppointment,
}: AppointmentTableHookProps) {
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

  function handleCancelClick(appointment: AppointmentListRecord) {
    if (isAdmin) {
      setAdminTarget(appointment);
      setAdminReason("");
    } else {
      void cancelAppointment(appointment.id);
    }
  }

  function handleStart(appointmentId: string) {
    void startAppointment(appointmentId);
  }

  function handleConfirmAdminCancel() {
    if (!adminTarget || !adminReason || cancelingId) return;
    void cancelAppointment(adminTarget.id, adminReason);
  }

  function handleCloseAdminDialog() {
    setAdminTarget(null);
    setAdminReason("");
  }

  return {
    isAdmin,
    isDoctor,
    isPatient,
    actorId: actor.id,
    cancelingId,
    adminTarget,
    adminReason,
    setAdminReason,
    handleCancelClick,
    handleStart,
    handleConfirmAdminCancel,
    handleCloseAdminDialog,
  };
}
