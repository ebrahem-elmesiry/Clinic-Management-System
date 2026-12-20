"use client";

import { Label } from "@/shared/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import type { ClinicFieldType } from "../../types/settings";
import {
  BUFFER_TIME_OPTIONS,
  DURATION_OPTIONS,
} from "../../constants/clinicInfo";

interface AppointmentPreferencesProps {
  bufferTime: number;
  duration: number;
  onChange: (value: string, type: ClinicFieldType) => void;
}

export default function AppointmentPreferences({
  duration,
  bufferTime,
  onChange,
}: AppointmentPreferencesProps) {
  return (
    <div className="mt-6 pt-6 border-t border-gray-200 dark:border-slate-700">
      <h3 className="text-base font-medium text-gray-900 dark:text-slate-100 mb-5">
        Appointment Preferences
      </h3>

      <div className="space-y-5">
        <div>
          <Label htmlFor="appointmentDuration">
            Default Appointment Duration (minutes)
          </Label>
          <Select
            value={String(duration)}
            onValueChange={(value) => onChange(value, "duration")}
          >
            <SelectTrigger
              id="appointmentDuration"
              className="w-full max-w-xs mt-2"
            >
              <SelectValue placeholder="Select duration" />
            </SelectTrigger>
            <SelectContent>
              {DURATION_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label htmlFor="bufferTime">Buffer Time Between Appointments</Label>
          <Select
            value={String(bufferTime)}
            onValueChange={(value) => onChange(value, "buffer_time")}
          >
            <SelectTrigger id="bufferTime" className="w-full max-w-xs mt-2">
              <SelectValue placeholder="Select buffer time" />
            </SelectTrigger>
            <SelectContent>
              {BUFFER_TIME_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}
