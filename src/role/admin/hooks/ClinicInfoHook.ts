"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { MESSAGES } from "@/role/admin/constants/messages";
import {
  clinicSettingsSchema,
  type ClinicSettings,
  type WorkingDay,
} from "@/role/admin/validations/settings/validation";
import {
  getClinicAction,
  updateClinicAction,
} from "@/app/(shell)/admin/settings/actions";
import { ClinicFieldType } from "../types/settings";

export default function ClinicInfoHook() {
  const [clinic, setClinic] = useState<ClinicSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadClinic = useCallback(async () => {
    setLoading(true);
    setError(null);

    const result = await getClinicAction();

    if (result.success) {
      setClinic(result.clinic);
    } else {
      setClinic(null);
      setError(result.error);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void loadClinic();
  }, [loadClinic]);

  function setClinicField(
    value: string,
    type: ClinicFieldType,
    timeType?: "opening" | "closing",
  ) {
    setClinic((prev) => {
      if (!prev) return prev;

      const field =
        type === "time"
          ? timeType === "closing"
            ? "closing_time"
            : "opening_time"
          : type;

      const newValue =
        type === "duration" || type === "buffer_time"
          ? value === ""
            ? 0
            : Number(value)
          : value;

      return {
        ...prev,
        [field]: newValue,
      };
    });
  }

  function toggleDay(day: WorkingDay) {
    setClinic((prev) => {
      if (!prev) return prev;

      return {
        ...prev,
        working_days: prev.working_days.includes(day)
          ? prev.working_days.filter((d) => d !== day)
          : [...prev.working_days, day],
      };
    });
  }

  async function handleSave() {
    if (!clinic) return;

    const result = clinicSettingsSchema.safeParse(clinic);

    if (!result.success) {
      toast.error(result.error.issues[0].message);
      return;
    }

    setSaving(true);
    const response = await updateClinicAction(result.data);
    setSaving(false);

    if (!response.success) {
      toast.error(response.error);
      return;
    }

    setClinic(response.clinic);
    toast.success(MESSAGES.clinicSettings.clinicInfo.success);
  }

  return {
    clinic,
    loading,
    saving,
    error,
    reload: loadClinic,
    setClinicField,
    toggleDay,
    handleSave,
  };
}
