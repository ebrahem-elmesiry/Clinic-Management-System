"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { MESSAGES } from "@/role/admin/constants/messages";
import type {
  SpecialtyInput,
  SpecialtySettings,
} from "@/role/admin/validations/settings/validation";
import {
  createSpecialtyAction,
  disableSpecialtyAction,
  getSpecialtiesAction,
  updateSpecialtyAction,
} from "@/app/(shell)/admin/settings/actions";

function sortByName(rows: SpecialtySettings[]): SpecialtySettings[] {
  return [...rows].sort((a, b) => a.name.localeCompare(b.name));
}

export default function SpecialtiesHook() {
  const [specialties, setSpecialties] = useState<SpecialtySettings[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSpecialties = useCallback(async () => {
    setLoading(true);
    setError(null);

    const result = await getSpecialtiesAction();

    if (result.success) {
      setSpecialties(result.specialties);
    } else {
      setSpecialties([]);
      setError(result.error);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void loadSpecialties();
  }, [loadSpecialties]);

  async function saveSpecialty(
    input: SpecialtyInput,
    id?: string,
  ): Promise<boolean> {
    setSaving(true);

    const result = id
      ? await updateSpecialtyAction({ ...input, id })
      : await createSpecialtyAction(input);

    setSaving(false);

    if (!result.success) {
      toast.error(result.error);
      return false;
    }

    setSpecialties((prev) =>
      sortByName(
        id
          ? prev.map((row) => (row.id === id ? result.specialty : row))
          : [...prev, result.specialty],
      ),
    );

    toast.success(
      id ? MESSAGES.specialties.updated : MESSAGES.specialties.created,
    );

    return true;
  }

  async function disableSpecialty(id: string): Promise<boolean> {
    setSaving(true);

    const result = await disableSpecialtyAction(id);

    setSaving(false);

    if (!result.success) {
      toast.error(result.error);
      return false;
    }

    setSpecialties((prev) =>
      prev.map((row) => (row.id === id ? result.specialty : row)),
    );

    toast.success(MESSAGES.specialties.disabled);

    return true;
  }

  return {
    specialties,
    loading,
    saving,
    error,
    reload: loadSpecialties,
    saveSpecialty,
    disableSpecialty,
  };
}
