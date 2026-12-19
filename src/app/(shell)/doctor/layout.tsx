import { requirePageActor } from "@/server/auth";

export default async function DoctorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requirePageActor("doctor");
  return <>{children}</>;
}
