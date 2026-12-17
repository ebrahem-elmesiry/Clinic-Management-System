import { cookies } from "next/headers";
import { createClient } from "../../utils/supabase/server";
import { assertServerOnly } from "./guard";

assertServerOnly("supabase-session");

/**
 * Session client: uses the publishable key + the user's cookies.
 * Every query runs as the logged-in user, so RLS still applies.
 * Use this for RPC calls and reads.
 */
export async function createSessionClient() {
  const cookieStore = await cookies();
  return createClient(cookieStore);
}
