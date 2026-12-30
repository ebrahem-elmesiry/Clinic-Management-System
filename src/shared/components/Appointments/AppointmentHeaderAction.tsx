"use client";

import { useAuth } from "@/providers/AuthProvider";
import AddNewAppointmentModal from "@/role/patient/modals/addNewAppointment/AddNewAppointment";
import useAppointmentModalHook from "@/shared/hooks/appointments/AppointmentModalHook";
import type { AppointmentListRecord } from "@/shared/types/appointment";

interface AppointmentHeaderActionProps {
  onCreated: (appointment: AppointmentListRecord) => void;
}

export default function AppointmentHeaderAction({
  onCreated,
}: AppointmentHeaderActionProps) {
  const { role } = useAuth();

  const { isCreateOpen, openCreateModal, closeCreateModal } =
    useAppointmentModalHook();

  if (role !== "patient") return null;

  return (
    <AddNewAppointmentModal
      open={isCreateOpen}
      onOpenChange={(open: boolean) =>
        open ? openCreateModal() : closeCreateModal()
      }
      onCreated={onCreated}
    />
  );
}
