"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/providers/AuthProvider";
import type {
  BookedTimeRange,
  PatientBookingSpecialty,
} from "@/shared/types/appointment";
import {
  busySchedule,
  doctors,
  specialties,
} from "@/shared/constants/appointments";
import {
  AppointmentFormData,
  UseAddNewAppointmentProps,
} from "../../types/appointment";
import { addMinutes, parse, format } from "date-fns";
import { FollowUpAppointment } from "@/role/doctor/types/type";
import type { ClinicSettings } from "@/role/admin/validations/settings/validation";
import {
  createAppointmentAction,
  getBookedTimesAction,
  getClinicInfoAction,
  getPatientBookingSpecialtiesAction,
} from "@/app/(shell)/appointments/actions";

export default function useAddNewAppointment({
  open = false,
  onOpenChange,
  prefill,
  onSchedule,
  onCreated,
  clinicInfo: propClinicInfo,
  isFollowUp = false,
}: UseAddNewAppointmentProps) {
  const { profile } = useAuth();
  const isFollowUpMode = Boolean(isFollowUp);

  const [form, setForm] = useState<AppointmentFormData>({
    date: "",
    time: "",
    specialty_id: prefill?.specialtyId ?? "",
    patientName: prefill?.patientName ?? profile.name,
    reason: "",
    notes: "",
  });

  const [patientSpecialties, setPatientSpecialties] = useState<
    PatientBookingSpecialty[]
  >([]);
  const [patientClinicInfo, setPatientClinicInfo] =
    useState<ClinicSettings | null>(null);
  const [isInitialLoading, setIsInitialLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [bookedRanges, setBookedRanges] = useState<BookedTimeRange[]>([]);
  const [isBookedLoading, setIsBookedLoading] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submittingRef = useRef(false);

  const clinicInfo = isFollowUpMode ? (propClinicInfo ?? null) : patientClinicInfo;

  useEffect(() => {
    if (isFollowUpMode || !open) return;

    let cancelled = false;
    setIsInitialLoading(true);
    setLoadError(null);
    setPatientSpecialties([]);
    setPatientClinicInfo(null);

    void (async () => {
      try {
        const [specialtiesResult, clinicResult] = await Promise.all([
          getPatientBookingSpecialtiesAction(),
          getClinicInfoAction(),
        ]);

        if (cancelled) return;

        if (!specialtiesResult.success) {
          setLoadError(specialtiesResult.error);
          return;
        }

        if (!clinicResult.success) {
          setLoadError(clinicResult.error);
          return;
        }

        setPatientSpecialties(specialtiesResult.specialties);
        setPatientClinicInfo(clinicResult.clinic);
      } catch {
        if (!cancelled) {
          setLoadError("An unexpected error occurred");
        }
      } finally {
        if (!cancelled) {
          setIsInitialLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isFollowUpMode, open, reloadToken]);

  useEffect(() => {
    if (isFollowUpMode || !open) {
      setBookedRanges([]);
      setIsBookedLoading(false);
      return;
    }

    const specialtyId = form.specialty_id;
    const date = form.date;

    if (!specialtyId || !date) {
      setBookedRanges([]);
      setIsBookedLoading(false);
      return;
    }

    let cancelled = false;
    setIsBookedLoading(true);
    setBookedRanges([]);

    void getBookedTimesAction({ specialty_id: specialtyId, date })
      .then((result) => {
        if (cancelled) return;

        if (result.success) {
          setBookedRanges(result.ranges);
        } else {
          setBookedRanges([]);
          toast.error(result.error);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setBookedRanges([]);
        toast.error("An unexpected error occurred");
      })
      .finally(() => {
        if (!cancelled) setIsBookedLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isFollowUpMode, open, form.specialty_id, form.date]);

  function handleBusyAppointment(value: string) {
    if (isFollowUpMode) {
      const busyAppointment = busySchedule.find((b) => b.day === form.date);
      const bufferTime = propClinicInfo?.buffer_time ?? 0;

      return (
        busyAppointment?.appointments.some((b) => {
          if (b.specialty.id !== form.specialty_id) return false;
          const busyStart = parse(b.time.start, "HH:mm", new Date());
          const busyEnd = addMinutes(
            parse(b.time.end, "HH:mm", new Date()),
            bufferTime,
          );

          const selectedTime = parse(value, "HH:mm", new Date());
          return selectedTime >= busyStart && selectedTime <= busyEnd;
        }) ?? false
      );
    }

    return bookedRanges.some(
      (range) => value > range.start_time && value < range.end_time,
    );
  }

  function resetForm() {
    setForm({
      date: "",
      time: "",
      specialty_id: prefill?.specialtyId ?? "",
      patientName: prefill?.patientName ?? profile.name,
      reason: "",
      notes: "",
    });
    setBookedRanges([]);
    setSubmitError(null);
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && (isSubmitting || submittingRef.current)) return;

    if (!nextOpen) {
      resetForm();
    }

    onOpenChange?.(nextOpen);
  }

  function retryLoad() {
    setReloadToken((token) => token + 1);
  }

  const handleScheduleChange = (
    field: "specialty_id" | "date" | "time",
    value: string,
  ) => {
    setSubmitError(null);
    setForm((prev) => {
      if (field === "specialty_id" || field === "date") {
        return {
          ...prev,
          [field]: value,
          time: "",
        };
      }
      return {
        ...prev,
        [field]: value,
      };
    });
  };

  const handleDetailsChange = (
    field: "patientName" | "reason" | "notes",
    value: string,
  ) => {
    setSubmitError(null);
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  function getSelectedSpecialty() {
    return specialties.find((s) => s.id === form.specialty_id);
  }

  function getSpecialtyDoctor(specialty: (typeof specialties)[number]) {
    return doctors.find((d) => d.id === specialty.doctor_id);
  }

  function buildScheduleData(
    specialty: (typeof specialties)[number],
    startTime: string,
  ): FollowUpAppointment {
    return {
      patientName: form.patientName,
      specialty: specialty.name,
      date: form.date,
      time: startTime,
      type: "follow_up",
      notes: form.notes,
    };
  }

  async function handlePatientSchedule(startTime: string) {
    if (submittingRef.current) return;

    const specialty = patientSpecialties.find(
      (item) => item.id === form.specialty_id,
    );
    if (!specialty) {
      toast.info("Please select a specialty.");
      return;
    }

    if (!form.date) {
      toast.info("Please select a date.");
      return;
    }

    if (!startTime) {
      toast.info("Please select time.");
      return;
    }

    if (handleBusyAppointment(startTime)) {
      toast.info("Please select a different time.");
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const result = await createAppointmentAction({
        specialty_id: specialty.id,
        date: form.date,
        start_time: startTime,
        reason: form.reason.trim() || null,
      });

      if (!result.success) {
        setSubmitError(result.error);
        toast.error(result.error);
        return;
      }

      toast.success("Appointment scheduled successfully.");
      resetForm();
      onCreated?.(result.appointment);
      onOpenChange?.(false);
    } catch {
      const message = "An unexpected error occurred";
      setSubmitError(message);
      toast.error(message);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  function handleFollowUpSchedule(e: React.FormEvent) {
    e.preventDefault();

    const specialty = getSelectedSpecialty();
    if (!specialty) {
      toast.info("Please select a specialty.");
      return;
    }

    const startTime = form.time;
    if (!startTime) {
      toast.info("Please select time.");
      return;
    }

    const doctor = getSpecialtyDoctor(specialty);
    if (!doctor) {
      toast.info("Please select a specialty.");
      return;
    }

    if (handleBusyAppointment(startTime)) {
      toast.info("Please select a different time.");
      return;
    }

    onSchedule?.(buildScheduleData(specialty, startTime));
    toast.success("Appointment has been saved.");
    resetForm();
    onOpenChange?.(false);
  }

  function handleSchedule(e: React.FormEvent) {
    e.preventDefault();

    if (isFollowUpMode) {
      handleFollowUpSchedule(e);
      return;
    }

    void handlePatientSchedule(form.time ?? "");
  }

  const specialtyOptions = isFollowUpMode
    ? specialties.map((specialty) => ({
        id: specialty.id,
        name: specialty.name,
      }))
    : patientSpecialties.map((specialty) => ({
        id: specialty.id,
        name: specialty.name,
      }));

  const specialty_price = isFollowUpMode
    ? (specialties.find((s) => s.id === form.specialty_id)?.price ?? 0)
    : (patientSpecialties.find((s) => s.id === form.specialty_id)
        ?.consultationPrice ?? 0);

  return {
    form,
    clinicInfo,
    isInitialLoading,
    loadError,
    retryLoad,
    isBookedLoading,
    isSubmitting,
    submitError,
    workTime: clinicInfo
      ? {
          start: clinicInfo.opening_time,
          end: clinicInfo.closing_time,
        }
      : { start: "00:00", end: "23:59" },
    handleBusyAppointment,
    handleOpenChange,
    resetForm,
    handleScheduleChange,
    handleDetailsChange,
    handleSchedule,
    specialties: specialtyOptions,
    specialty_price,
  };
}
