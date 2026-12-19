import { requirePageActor } from "@/server/auth";

export default async function PatientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requirePageActor("patient");
  return <>{children}</>;
}
