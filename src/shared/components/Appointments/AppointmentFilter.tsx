"use client";

import TableSearch from "@/shared/components/TableSearch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import AppointmentFilterHook from "@/shared/hooks/appointments/AppointmentFilterHook";
import { useAuth } from "@/providers/AuthProvider";
import { APPOINTMENT_STATUSES } from "@/shared/constants/appointments";
import type { AppointmentFilterSpecialty } from "@/shared/types/appointment";

interface AppointmentFilterProps {
  specialties?: AppointmentFilterSpecialty[];
}

export default function AppointmentFilter({
  specialties = [],
}: AppointmentFilterProps) {
  const {
    search,
    setSearch,
    handleSearch,
    handleFilter,
    isPending,
    selectedStatus,
    selectedSpecialty,
  } = AppointmentFilterHook();
  const { role } = useAuth();
  const canFilterBySpecialty = role === "admin" || role === "patient";

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex-1 min-w-50">
          <TableSearch
            placeholder="Search appointments..."
            value={search}
            onChange={setSearch}
            onSubmit={handleSearch}
            loading={isPending}
          />
        </div>
        {canFilterBySpecialty && (
          <Select
            value={selectedSpecialty}
            onValueChange={(value) => handleFilter("specialty", value)}
            disabled={isPending}
          >
            <SelectTrigger className="w-45">
              <SelectValue placeholder="Filter by Specialty" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Specialties</SelectItem>
              {specialties.map((specialty) => (
                <SelectItem key={specialty.id} value={specialty.id}>
                  {specialty.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Select
          value={selectedStatus}
          onValueChange={(value) => handleFilter("status", value)}
          disabled={isPending}
        >
          <SelectTrigger className="w-45">
            <SelectValue placeholder="Filter by Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            {APPOINTMENT_STATUSES.map((status) => (
              <SelectItem key={status} value={status}>
                {status.charAt(0).toUpperCase() +
                  status.slice(1).replace(/_/g, " ")}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
