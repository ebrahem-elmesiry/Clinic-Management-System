"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import ConfirmDeleteDialog from "@/shared/components/ConfirmDeleteDialog";
import type { SpecialtySettings } from "@/role/admin/validations/settings/validation";
import SpecialtiesHook from "../../../hooks/SpecialtiesHook";
import SpecialtyDialog from "./SpecialtyDialog";
import SpecialtyRow from "./SpecialtyRow";

export default function Specialties() {
  const {
    specialties,
    loading,
    saving,
    error,
    reload,
    saveSpecialty,
    disableSpecialty,
  } = SpecialtiesHook();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<SpecialtySettings | null>(null);
  const [pendingDisable, setPendingDisable] =
    useState<SpecialtySettings | null>(null);

  function openAdd() {
    setEditing(null);
    setDialogOpen(true);
  }

  function openEdit(specialty: SpecialtySettings) {
    setEditing(specialty);
    setDialogOpen(true);
  }

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 p-6">
        <h2 className="text-lg text-gray-900 dark:text-slate-100 mb-6">
          Specialties
        </h2>
        <p className="text-sm text-gray-500 dark:text-slate-400">
          Loading specialties...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 p-6">
        <h2 className="text-lg text-gray-900 dark:text-slate-100 mb-6">
          Specialties
        </h2>
        <p className="text-sm text-red-600 dark:text-red-400 mb-4">{error}</p>
        <Button type="button" variant="outline" onClick={reload}>
          Try Again
        </Button>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg text-gray-900 dark:text-slate-100">
          Specialties
        </h2>

        <Button type="button" onClick={openAdd}>
          <Plus className="w-4 h-4 mr-2" />
          Add Specialty
        </Button>
      </div>

      {specialties.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-slate-400">
          No specialties yet.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <div className="min-w-112.5">
            <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_7rem_auto] gap-2 text-xs text-gray-500 dark:text-slate-400 pb-2">
              <div>Specialty</div>
              <div>Consultation Fee</div>
              <div>Follow-up Fee</div>
              <div>Status</div>
              <div className="text-right">Actions</div>
            </div>

            {specialties.map((specialty) => (
              <SpecialtyRow
                key={specialty.id}
                specialty={specialty}
                onEdit={openEdit}
                onDisable={setPendingDisable}
              />
            ))}
          </div>
        </div>
      )}

      <SpecialtyDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        specialty={editing}
        saving={saving}
        onSubmit={(input) => saveSpecialty(input, editing?.id)}
      />

      <ConfirmDeleteDialog
        open={pendingDisable !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDisable(null);
        }}
        title="Disable Specialty"
        description={
          pendingDisable
            ? `${pendingDisable.name} will be disabled and cannot be used for new appointments.`
            : ""
        }
        confirmText="Disable"
        cancelText="Cancel"
        onConfirm={() => {
          const target = pendingDisable;
          setPendingDisable(null);
          if (target) void disableSpecialty(target.id);
        }}
      />
    </div>
  );
}
