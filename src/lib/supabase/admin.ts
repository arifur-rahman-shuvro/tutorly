import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Service-role client. Bypasses RLS. Use ONLY in server actions/route handlers after the caller
 * has been verified as the teacher (see requireTeacher) or for login throttling.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export function studentEmail(code: string) {
  const domain = process.env.STUDENT_EMAIL_DOMAIN || "students.tutorly.invalid";
  return `${code.trim().toLowerCase()}@${domain}`;
}
