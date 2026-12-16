import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Row = Record<string, any>;

async function load() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, profile: null as Row | null };
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  return { supabase, user, profile: profile as Row | null };
}

/** Page/action guard for teacher routes. Redirects when the caller is not the teacher. */
export async function requireTeacher() {
  const { supabase, user, profile } = await load();
  if (!user) redirect("/login");
  if (!profile || profile.role !== "teacher") redirect("/login?err=" + encodeURIComponent("Teacher access only."));
  return { supabase, user, profile };
}

/** Page/action guard for student routes. A deactivated student is signed out immediately. */
export async function requireStudent() {
  const { supabase, user, profile } = await load();
  if (!user) redirect("/login");
  // RLS hides the profile of an inactive student, so a missing/inactive profile means "not allowed".
  if (!profile || profile.role !== "student" || profile.status !== "active") redirect("/auth/signout?reason=inactive");
  return { supabase, user, profile };
}
