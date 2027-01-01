"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useAuth } from "@/providers/AuthProvider";
import {
  cancelAppointmentAction,
  startAppointmentAction,
} from "@/app/(shell)/appointments/actions";
import type { AppointmentListRecord } from "@/shared/types/appointment";
import type { CancellationReason } from "@/shared/validation/appointment";
import { getCurrentClinicMonth } from "@/shared/utils/appointment";

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export default function useAppointmentsPage(
  initialAppointments: AppointmentListRecord[],
) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { role, actor } = useAuth();
  const [appointments, setAppointments] =
    useState<AppointmentListRecord[]>(initialAppointments);
  const [startingId, setStartingId] = useState<string | null>(null);

  useEffect(() => {
    setAppointments(initialAppointments);
  }, [initialAppointments]);

  function handleCreated(appointment: AppointmentListRecord) {
    // Only add the created appointment if it matches the current view
    // (same filters as get_appointments) so local state stays consistent.
    const monthParam = searchParams.get("month");
    const viewMonth =
      monthParam && MONTH_PATTERN.test(monthParam)
        ? monthParam
        : getCurrentClinicMonth();

    if (appointment.date.slice(0, 7) !== viewMonth) return;

    const status = searchParams.get("status");
    if (status && status !== "all" && appointment.status !== status) return;

    const specialty = searchParams.get("specialty");
    if (specialty && appointment.specialty_id !== specialty) return;

    const search = searchParams.get("search")?.trim().toLowerCase() ?? "";
    // Specialty name matches search only for Patient/Admin (same as RPC).
    if (search) {
      const matchesPatient = appointment.patient_name
        .toLowerCase()
        .includes(search);
      const matchesDoctor = appointment.doctor_name
        .toLowerCase()
        .includes(search);
      const matchesSpecialty =
        role !== "doctor" &&
        appointment.specialty_name.toLowerCase().includes(search);

      if (!matchesPatient && !matchesDoctor && !matchesSpecialty) return;
    }

    setAppointments((prev) => {
      const exists = prev.some((item) => item.id === appointment.id);
      const next = exists
        ? prev.map((item) =>
            item.id === appointment.id ? appointment : item,
          )
        : [...prev, appointment];

      return [...next].sort((a, b) =>
        `${a.date} ${a.start_time}`.localeCompare(
          `${b.date} ${b.start_time}`,
        ),
      );
    });
  }

  async function handleCancel(
    appointmentId: string,
    reason?: CancellationReason,
  ): Promise<boolean> {
    const automaticReason: CancellationReason | null =
      role === "patient"
        ? "PATIENT_CANNOT_ATTEND"
        : role === "doctor"
          ? "PATIENT_NO_SHOW"
          : null;
    const finalReason = reason ?? automaticReason;

    try {
      const result = await cancelAppointmentAction({
        appointmentId,
        reason: finalReason,
      });

      if (!result.success) {
        toast.error(result.error);
        return false;
      }

      setAppointments((prev) =>
        prev.map((item) =>
          item.id === appointmentId
            ? {
                ...item,
                status: "cancelled",
                cancellation_reason: finalReason ?? item.cancellation_reason,
                cancelled_by: actor.id,
                cancelled_at: new Date().toISOString(),
                cancelled_by_role: role,
              }
            : item,
        ),
      );
      toast.success("Appointment cancelled.");
      return true;
    } catch {
      toast.error("An unexpected error occurred");
      return false;
    }
  }

  async function handleStart(appointmentId: string) {
    const appointment = appointments.find((item) => item.id === appointmentId);
    if (!appointment) return;

    if (appointment.status === "in_progress") {
      router.push(`/doctor/visit-notes?appointment_id=${appointmentId}`);
      return;
    }

    if (appointment.status !== "confirmed" || startingId) return;

    setStartingId(appointmentId);
    try {
      const result = await startAppointmentAction({ appointmentId });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      router.push(`/doctor/visit-notes?appointment_id=${appointmentId}`);
    } catch {
      toast.error("An unexpected error occurred");
    } finally {
      setStartingId(null);
    }
  }

  return {
    appointments,
    startingId,
    handleCreated,
    handleCancel,
    handleStart,
  };
}
