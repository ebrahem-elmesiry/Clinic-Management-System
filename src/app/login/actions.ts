"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { ROLE_HOME } from "@/shared/constants/roles";
import { AppError, appErrorFromRpc } from "@/server/errors";
import { createSessionClient } from "@/server/supabase-session";
import { parseInput } from "@/server/validation";
import {
  createPatientSchema,
  normalizePhone,
} from "@/shared/validation/user-management";
import { UserRole } from "@/shared/types/Roletype";
import { signInInputSchema } from "@/shared/components/auth/validation/validation";

export type AuthActionResult = { error: string };

/**
 * Signs in with Supabase Auth.
 * The identifier decides the method:
 * - phone (full +20..., local 1012345678 or 01012345678) -> phone + password
 * - anything else                                        -> email + password
 * The role comes from the profile and decides where the user is sent.
 */
export async function signIn(input: {
  identifier: string;
  password: string;
}): Promise<AuthActionResult | void> {
  const parsed = signInInputSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const { identifier, password } = parsed.data;
  const supabase = await createSessionClient();
  const phone = normalizePhone(identifier);

  const { data: authData, error: authError } = phone
    ? await supabase.auth.signInWithPassword({
        phone,
        password,
      })
    : await supabase.auth.signInWithPassword({
        email: identifier,
        password,
      });

  if (authError || !authData.user) {
    return { error: "Invalid email/phone or password" };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", authData.user.id)
    .maybeSingle<{ id: string; role: UserRole; is_active: boolean }>();

  if (profileError || !profile) {
    await supabase.auth.signOut();
    return { error: "Could not load your profile" };
  }

  if (!profile.is_active) {
    await supabase.auth.signOut();
    return { error: "This account is disabled" };
  }

  redirect(ROLE_HOME[profile.role]);
}

/**
 * Patient self-registration:
 * 1) Supabase Auth phone sign-up (no SMS confirmation locally)
 * 2) RPC create_patient_account with the new session
 */
export async function signUpPatient(input: {
  name: string;
  phone: string;
  password: string;
  dateOfBirth: string;
  gender: "male" | "female";
}): Promise<AuthActionResult | void> {
  let data: z.infer<typeof createPatientSchema>;

  try {
    data = parseInput(createPatientSchema, input);
  } catch (error) {
    if (error instanceof AppError) {
      return { error: error.message };
    }
    throw error;
  }

  const supabase = await createSessionClient();

  const { data: authData, error: authError } = await supabase.auth.signUp({
    phone: data.phone,
    password: data.password,
    options: {
      data: { name: data.name, role: "patient" },
    },
  });

  if (authError || !authData.user) {
    if (
      authError?.code === "phone_exists" ||
      authError?.message.toLowerCase().includes("already")
    ) {
      return { error: "This phone number is already in use" };
    }
    return { error: authError?.message ?? "Could not create the account" };
  }

  if (!authData.session) {
    await supabase.auth.signOut();
    return { error: "Phone confirmation is required but SMS is disabled" };
  }

  const { error: rpcError } = await supabase.rpc("create_patient_account", {
    p_profile_id: authData.user.id,
    p_name: data.name,
    p_phone: data.phone,
    p_date_of_birth: data.dateOfBirth,
    p_gender: data.gender,
  });

  if (rpcError) {
    await supabase.auth.signOut();
    return { error: appErrorFromRpc(rpcError).message };
  }

  redirect(ROLE_HOME.patient);
}

export async function signOut(): Promise<void> {
  const supabase = await createSessionClient();
  await supabase.auth.signOut();
  redirect("/login");
}
