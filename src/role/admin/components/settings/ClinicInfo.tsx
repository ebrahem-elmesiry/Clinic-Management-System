"use client";

import { AlertCircle } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import ClinicInfoHook from "../../hooks/ClinicInfoHook";
import ClinicForm from "./ClinicForm";
import WorkingDays from "./WorkingDays";
import AppointmentPreferences from "./AppointmentPreferences";

export default function ClinicInfo() {
  const {
    clinic,
    loading,
    saving,
    error,
    reload,
    setClinicField,
    toggleDay,
    handleSave,
  } = ClinicInfoHook();

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 p-6">
        <h2 className="text-lg text-gray-900 dark:text-slate-100 mb-6">
          Clinic Information
        </h2>
        <p className="text-sm text-gray-500 dark:text-slate-400">
          Loading clinic settings...
        </p>
      </div>
    );
  }

  if (error || !clinic) {
    return (
      <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 p-6">
        <h2 className="text-lg text-gray-900 dark:text-slate-100 mb-6">
          Clinic Information
        </h2>
        <div className="flex items-start gap-3 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-900/20 p-4">
          <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
          <p className="text-sm text-red-700 dark:text-red-300">
            {error ?? "Clinic settings not found"}
          </p>
        </div>
        <div className="flex justify-end">
          <Button type="button" onClick={reload} className="mt-4">
            Try again
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 p-6">
      <h2 className="text-lg text-gray-900 dark:text-slate-100 mb-6">
        Clinic Information
      </h2>

      <ClinicForm clinicInfo={clinic} onChange={setClinicField} />

      <WorkingDays workingDays={clinic.working_days} onToggleDay={toggleDay} />

      <AppointmentPreferences
        bufferTime={clinic.buffer_time}
        duration={clinic.duration}
        onChange={setClinicField}
      />

      <div className="flex justify-end">
        <Button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="mt-4"
        >
          {saving ? "Saving..." : "Save Changes"}
        </Button>
      </div>
    </div>
  );
}
