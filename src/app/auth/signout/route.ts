import { NextResponse, type NextRequest } from "next/server";
import { createSessionClient } from "@/server/supabase-session";

/**
 * Clears the session and returns to /login.
 * Used when a page finds out the account is disabled (server components
 * cannot modify cookies).
 */
export async function GET(request: NextRequest) {
  const supabase = await createSessionClient();
  await supabase.auth.signOut();

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  if (request.nextUrl.searchParams.get("reason") === "disabled") {
    url.searchParams.set("error", "ACCOUNT_DISABLED");
  }

  return NextResponse.redirect(url);
}
