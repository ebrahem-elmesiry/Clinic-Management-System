import { redirect } from "next/navigation";
import { getCurrentActor } from "@/server/auth";
import { ROLE_HOME } from "@/shared/constants/roles";
import AuthPage from "@/shared/components/auth/components/AuthPage";

const ERROR_MESSAGES: Record<string, string> = {
  ACCOUNT_DISABLED: "This account is disabled",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const actor = await getCurrentActor();

  if (actor) {
    redirect(actor.is_active ? ROLE_HOME[actor.role] : "/auth/signout?reason=disabled");
  }

  const { error } = await searchParams;

  return <AuthPage initialError={error ? ERROR_MESSAGES[error] : undefined} />;
}
