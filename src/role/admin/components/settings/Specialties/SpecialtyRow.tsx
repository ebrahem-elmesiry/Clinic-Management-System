"use client";

import { Ban, Pencil } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import StatusBadge from "@/shared/components/Appointments/StatusBadge";
import type { SpecialtySettings } from "@/role/admin/validations/settings/validation";

interface SpecialtyRowProps {
  specialty: SpecialtySettings;
  onEdit: (specialty: SpecialtySettings) => void;
  onDisable: (specialty: SpecialtySettings) => void;
}

export default function SpecialtyRow({
  specialty,
  onEdit,
  onDisable,
}: SpecialtyRowProps) {
  return (
    <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_7rem_auto] gap-2 items-center border-t border-gray-100 dark:border-slate-700/50 py-2">
      <div className="text-sm text-gray-900 dark:text-slate-100">
        {specialty.name}
      </div>

      <div className="text-sm text-gray-700 dark:text-slate-300">
        {specialty.consultation_price} EGP
      </div>

      <div className="text-sm text-gray-700 dark:text-slate-300">
        {specialty.follow_up_price} EGP
      </div>

      <div>
        <StatusBadge status={specialty.is_active ? "active" : "inactive"} />
      </div>

      <div className="flex items-center justify-end gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onEdit(specialty)}
          disabled={!specialty.is_active}
          aria-label="Edit specialty"
        >
          <Pencil className="w-4 h-4" />
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onDisable(specialty)}
          disabled={!specialty.is_active}
          aria-label="Disable specialty"
        >
          <Ban className="w-4 h-4 text-red-500" />
        </Button>
      </div>
    </div>
  );
}
