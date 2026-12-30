import AppointmentsPage from "@/shared/components/Appointments/AppointmentsPage";
import { loadAppointmentsPageData } from "@/app/(shell)/appointments/page-data";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { appointments } = await loadAppointmentsPageData(await searchParams);

  return <AppointmentsPage initialAppointments={appointments} />;
}
