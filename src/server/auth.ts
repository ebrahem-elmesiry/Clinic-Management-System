import type { SupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { ROLE_HOME } from "@/shared/constants/roles";
import { AppError } from "./errors";
import { createSessionClient } from "./supabase-session";

export type ProfileRole = "patient" | "doctor" | "admin";

export type Actor = {
  id: string;
  name: string;
  role: ProfileRole;
  is_active: boolean;
};

/**
 * The auth session tells us who the user is.
 * The profile row tells us the role and whether the account is active.
 */
export async function getSessionActor(
  supabase: SupabaseClient,
): Promise<Actor> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new AppError("AUTH_REQUIRED", "You must sign in first");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, name, role, is_active")
    .eq("id", user.id)
    .maybeSingle<Actor>();

  if (profileError) {
    throw new AppError("UNKNOWN", profileError.message, {
      details: profileError.details,
      sqlState: profileError.code,
    });
  }

  if (!profile) {
    throw new AppError("AUTH_REQUIRED", "No profile exists for this account");
  }

  return {
    id: profile.id,
    name: profile.name,
    role: profile.role,
    is_active: profile.is_active,
  };
}

/**
 * Server-side guard used by every operation.
 * Returns the session client so the operation can call trusted RPCs
 * as the logged-in user (auth.uid() is preserved).
 */
export async function requireActor(roles?: ProfileRole[]) {
  const supabase = await createSessionClient();
  const actor = await getSessionActor(supabase);

  if (!actor.is_active) {
    throw new AppError("ACCOUNT_DISABLED", "This account is disabled");
  }

  if (roles && !roles.includes(actor.role)) {
    throw new AppError("FORBIDDEN", "You do not have permission to perform this action");
  }

  return { supabase, actor };
}

/**
 * Reads the current actor without throwing when there is no session.
 * Used by pages/layouts to decide what to render or redirect.
 */
export async function getCurrentActor(): Promise<Actor | null> {
  const supabase = await createSessionClient();

  try {
    return await getSessionActor(supabase);
  } catch (error) {
    if (error instanceof AppError && error.code === "AUTH_REQUIRED") {
      return null;
    }
    throw error;
  }
}

/**
 * Page/layout guard:
 * - no session        -> /login
 * - disabled account  -> /auth/signout (clears the session)
 * - wrong role        -> the user's own dashboard
 */
export async function requirePageActor(role?: ProfileRole): Promise<Actor> {
  const actor = await getCurrentActor();

  if (!actor) {
    redirect("/login");
  }

  if (!actor.is_active) {
    redirect("/auth/signout?reason=disabled");
  }

  if (role && actor.role !== role) {
    redirect(ROLE_HOME[actor.role]);
  }

  return actor;
}
