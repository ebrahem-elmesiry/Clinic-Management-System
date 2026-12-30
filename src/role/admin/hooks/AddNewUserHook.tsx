"use client";

import React, { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  createDoctorAction,
  createPatientAction,
  getDoctorSpecialtyOptionsAction,
  updateDoctorAction,
  updatePatientAction,
  type AccountActionResult,
} from "@/app/(shell)/admin/user-management/actions";
import {
  createDoctorFormSchema,
  createPatientFormSchema,
  splitFullName,
  toLocalPhone,
  updateDoctorFormSchema,
  updatePatientFormSchema,
} from "@/role/admin/validations/users/validation";
import { MESSAGES } from "@/role/admin/constants/messages";
import type {
  CommonFormData,
  DoctorFormData,
  PatientFormData,
  SpecialtyOption,
  UserRecord,
  UserSaveMode,
} from "@/role/admin/types/user-management";

interface AddNewUserHookProps {
  users: UserRecord[];
  onSaved: (user: UserRecord, mode: UserSaveMode) => void;
}

const EMPTY_COMMON_DATA: CommonFormData = {
  role: undefined,
  firstName: "",
  lastName: "",
  password: "",
};

const EMPTY_DOCTOR_DATA: DoctorFormData = {
  email: "",
  specialtyId: "",
};

const EMPTY_PATIENT_DATA: PatientFormData = {
  phone: "",
  dateOfBirth: "",
  gender: "",
};

export default function AddNewUserHook({
  users,
  onSaved,
}: AddNewUserHookProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const modal = searchParams.get("modal");
  const modalId = searchParams.get("id");

  const [face, setFace] = useState<1 | 2>(1);
  const [commonData, setCommonData] =
    useState<CommonFormData>(EMPTY_COMMON_DATA);
  const [doctorData, setDoctorData] =
    useState<DoctorFormData>(EMPTY_DOCTOR_DATA);
  const [patientData, setPatientData] =
    useState<PatientFormData>(EMPTY_PATIENT_DATA);
  const [availableSpecialties, setAvailableSpecialties] = useState<
    SpecialtyOption[]
  >([]);
  const [specialtiesLoading, setSpecialtiesLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const editingUser = useMemo<UserRecord | null>(() => {
    if (modal !== "edit" || !modalId) return null;
    return users.find((user) => user.id === modalId) ?? null;
  }, [modal, modalId, users]);

  const open =
    modal === "add" || (editingUser !== null && editingUser.isActive);
  const isEditing = editingUser !== null;

  function resetForms() {
    setCommonData({ ...EMPTY_COMMON_DATA });
    setDoctorData({ ...EMPTY_DOCTOR_DATA });
    setPatientData({ ...EMPTY_PATIENT_DATA });
  }

  function populateForm(user: UserRecord) {
    const { firstName, lastName } = splitFullName(user.name);

    setCommonData({
      role: user.role,
      firstName,
      lastName,
      password: "",
    });

    if (user.role === "doctor") {
      setDoctorData({
        email: user.email,
        specialtyId: user.specialtyId,
      });
      setPatientData({ ...EMPTY_PATIENT_DATA });
    } else if (user.role === "patient") {
      setDoctorData({ ...EMPTY_DOCTOR_DATA });
      setPatientData({
        phone: toLocalPhone(user.phone),
        dateOfBirth: user.dateOfBirth,
        gender: user.gender,
      });
    }
  }

  function updateModalParams(
    next: { modal: "add" } | { modal: "edit"; id: string } | null,
  ) {
    const params = new URLSearchParams(searchParams.toString());

    if (!next) {
      params.delete("modal");
      params.delete("id");
    } else if (next.modal === "add") {
      params.set("modal", "add");
      params.delete("id");
    } else {
      params.set("modal", "edit");
      params.set("id", next.id);
    }

    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }

  useEffect(() => {
    if (modal === "add") {
      resetForms();
      setFace(1);
      return;
    }

    if (modal === "edit" && modalId) {
      const target = users.find((user) => user.id === modalId);

      if (!target) {
        // Users may still be loading; keep the dialog closed.
        return;
      }

      if (!target.isActive) {
        const params = new URLSearchParams(searchParams.toString());
        params.delete("modal");
        params.delete("id");
        const query = params.toString();
        router.replace(query ? `${pathname}?${query}` : pathname, {
          scroll: false,
        });
        return;
      }

      populateForm(target);
      setFace(2);
      return;
    }

    resetForms();
    setFace(1);
  }, [modal, modalId, users.length]);

  const editingDoctorId =
    editingUser?.role === "doctor" ? editingUser.id : undefined;

  useEffect(() => {
    if (!open || face !== 2 || commonData.role !== "doctor") {
      setSpecialtiesLoading(false);
      setAvailableSpecialties((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    let cancelled = false;
    setSpecialtiesLoading(true);
    setAvailableSpecialties((prev) => (prev.length === 0 ? prev : []));

    void getDoctorSpecialtyOptionsAction(editingDoctorId ?? null)
      .then((result) => {
        if (cancelled) return;

        setSpecialtiesLoading(false);

        if (!result.success) {
          setAvailableSpecialties([]);
          toast.error(result.error);
          return;
        }

        setAvailableSpecialties(result.specialties);
      })
      .catch(() => {
        if (cancelled) return;
        setSpecialtiesLoading(false);
        setAvailableSpecialties([]);
        toast.error("An unexpected error occurred");
      });

    return () => {
      cancelled = true;
    };
  }, [open, face, commonData.role, editingDoctorId]);

  function closeDialog() {
    resetForms();
    setFace(1);
    setAvailableSpecialties([]);
    setSpecialtiesLoading(false);
    updateModalParams(null);
  }

  function openCreate() {
    updateModalParams({ modal: "add" });
  }

  function openEdit(user: UserRecord) {
    if (!user.isActive) return;

    resetForms();
    populateForm(user);
    setFace(2);
    updateModalParams({ modal: "edit", id: user.id });
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) closeDialog();
  }

  function handleNext() {
    if (commonData.role) setFace(2);
  }

  function handleBack() {
    setFace(1);
  }

  async function runSubmit(
    action: () => Promise<AccountActionResult>,
  ): Promise<void> {
    setSaving(true);

    try {
      const result = await action();

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      const mode: UserSaveMode = isEditing ? "updated" : "created";
      toast.success(
        isEditing ? MESSAGES.users.updated : MESSAGES.users.created,
      );
      closeDialog();
      onSaved(result.user, mode);
    } catch {
      toast.error("An unexpected error occurred");
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const role = commonData.role;
    if (!role || saving) return;

    const fullName =
      `${commonData.firstName.trim()} ${commonData.lastName.trim()}`.trim();

    if (role === "doctor") {
      if (editingUser) {
        const parsed = updateDoctorFormSchema.safeParse({
          firstName: commonData.firstName,
          lastName: commonData.lastName,
          email: doctorData.email,
          specialtyId: doctorData.specialtyId,
        });

        if (!parsed.success) {
          toast.error(parsed.error.issues[0]?.message ?? "Invalid input");
          return;
        }

        await runSubmit(() =>
          updateDoctorAction({
            profileId: editingUser.id,
            name: fullName,
            email: parsed.data.email,
            specialtyId: parsed.data.specialtyId,
          }),
        );
        return;
      }

      const parsed = createDoctorFormSchema.safeParse({
        firstName: commonData.firstName,
        lastName: commonData.lastName,
        email: doctorData.email,
        password: commonData.password,
        specialtyId: doctorData.specialtyId,
      });

      if (!parsed.success) {
        toast.error(parsed.error.issues[0]?.message ?? "Invalid input");
        return;
      }

      await runSubmit(() =>
        createDoctorAction({
          name: fullName,
          email: parsed.data.email,
          password: parsed.data.password,
          specialtyId: parsed.data.specialtyId,
        }),
      );
      return;
    }

    if (editingUser) {
      const parsed = updatePatientFormSchema.safeParse({
        firstName: commonData.firstName,
        lastName: commonData.lastName,
        phone: patientData.phone,
        dateOfBirth: patientData.dateOfBirth,
        gender: patientData.gender,
      });

      if (!parsed.success) {
        toast.error(parsed.error.issues[0]?.message ?? "Invalid input");
        return;
      }

      await runSubmit(() =>
        updatePatientAction({
          profileId: editingUser.id,
          name: fullName,
          phone: parsed.data.phone,
          dateOfBirth: parsed.data.dateOfBirth,
          gender: parsed.data.gender,
        }),
      );
      return;
    }

    const parsed = createPatientFormSchema.safeParse({
      firstName: commonData.firstName,
      lastName: commonData.lastName,
      phone: patientData.phone,
      password: commonData.password,
      dateOfBirth: patientData.dateOfBirth,
      gender: patientData.gender,
    });

    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Invalid input");
      return;
    }

    await runSubmit(() =>
      createPatientAction({
        name: fullName,
        phone: parsed.data.phone,
        password: parsed.data.password,
        dateOfBirth: parsed.data.dateOfBirth,
        gender: parsed.data.gender,
      }),
    );
  }

  return {
    open,
    face,
    editingUser,
    commonData,
    setCommonData,
    doctorData,
    setDoctorData,
    patientData,
    setPatientData,
    availableSpecialties,
    specialtiesLoading,
    isEditing,
    saving,
    openCreate,
    openEdit,
    handleOpenChange,
    handleNext,
    handleBack,
    handleSubmit,
  };
}
