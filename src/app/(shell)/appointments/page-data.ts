import {
  getAppointmentFilterSpecialties,
  getAppointments,
} from "@/server/operations/appointments";
import type {
  AppointmentFilterSpecialty,
  AppointmentListRecord,
} from "@/shared/types/appointment";
import type { GetAppointmentsInput } from "@/shared/validation/appointment";
import { getCurrentClinicMonth } from "@/shared/utils/appointment";

type SearchParams = Record<string, string | string[] | undefined>;

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUS_VALUES = [
  "confirmed",
  "in_progress",
  "completed",
  "cancelled",
  "all",
] as const;

type StatusValue = (typeof STATUS_VALUES)[number];

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export async function loadAppointmentsPageData(
  searchParams: SearchParams,
  options?: { includeFilterSpecialties?: boolean },
): Promise<{
  appointments: AppointmentListRecord[];
  filterSpecialties: AppointmentFilterSpecialty[];
}> {
  const monthParam = firstValue(searchParams.month);
  const month =
    monthParam && MONTH_PATTERN.test(monthParam)
      ? monthParam
      : getCurrentClinicMonth();

  const statusParam = firstValue(searchParams.status);
  const status =
    statusParam && (STATUS_VALUES as readonly string[]).includes(statusParam)
      ? (statusParam as StatusValue)
      : undefined;

  const specialtyParam = firstValue(searchParams.specialty);
  const specialtyId =
    specialtyParam && UUID_PATTERN.test(specialtyParam)
      ? specialtyParam
      : undefined;

  const searchParam = firstValue(searchParams.search)?.trim();

  const input: GetAppointmentsInput = {
    month,
    status,
    specialtyId,
    search: searchParam || undefined,
  };

  const [appointments, filterSpecialties] = await Promise.all([
    getAppointments(input),
    options?.includeFilterSpecialties
      ? getAppointmentFilterSpecialties()
      : Promise.resolve([]),
  ]);

  return { appointments, filterSpecialties };
}
