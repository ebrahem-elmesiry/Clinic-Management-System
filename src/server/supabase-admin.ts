import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { assertServerOnly } from "./guard";

assertServerOnly("supabase-admin");

let cachedClient: SupabaseClient | null = null;

/**
 * service_role client. Bypasses RLS by design.
 *
 * Used only for Supabase Auth admin operations (create auth user).
 * All database writes still go through the trusted RPC functions
 * which re-check the acting user's role and is_active.
 */
export function getAdminClient(): SupabaseClient {
  if (cachedClient) return cachedClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL in .env.local");
  }

  if (!serviceKey) {
    throw new Error(
      "Missing SUPABASE_SERVICE_ROLE_KEY in .env.local (server-only variable).",
    );
  }

  if (
    serviceKey.startsWith("sb_publishable") ||
    serviceKey === process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  ) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY must be the service role key, not a publishable key.",
    );
  }

  cachedClient = createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return cachedClient;
}
