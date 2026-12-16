import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

async function handle(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = request.nextUrl.searchParams.get("reason") === "inactive"
    ? "?err=" + encodeURIComponent("This account is inactive. Please contact your teacher.")
    : "";
  return NextResponse.redirect(url, { status: 303 });
}

export const GET = handle;
export const POST = handle;
