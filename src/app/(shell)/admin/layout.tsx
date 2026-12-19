import { requirePageActor } from "@/server/auth";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requirePageActor("admin");
  return <>{children}</>;
}
