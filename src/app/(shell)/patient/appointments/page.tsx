import AppointmentsPage from "@/shared/components/Appointments/AppointmentsPage";
import { loadAppointmentsPageData } from "@/app/(shell)/appointments/page-data";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { appointments, filterSpecialties } = await loadAppointmentsPageData(
    await searchParams,
    { includeFilterSpecialties: true },
  );

  return (
    <AppointmentsPage
      initialAppointments={appointments}
      filterSpecialties={filterSpecialties}
    />
  );
}
