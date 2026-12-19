import { redirect } from "next/navigation";
import { requirePageActor } from "@/server/auth";
import { ROLE_HOME } from "@/shared/constants/roles";

export default async function HomePage() {
  const actor = await requirePageActor();
  redirect(ROLE_HOME[actor.role]);
}
