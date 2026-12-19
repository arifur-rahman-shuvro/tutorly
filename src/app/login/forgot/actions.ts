"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { normalizePhone } from "@/lib/phone";

const WINDOW_MS = 10 * 60 * 1000;

function back(kind: "ok" | "err", message: string): never {
  redirect(`/login/forgot?${kind}=` + encodeURIComponent(message));
}

/**
 * A student who forgot the password proves who they are with Student ID + the phone number the teacher registered.
 * On a match the teacher gets a request to set a new password. The answer is the same whether or not it matched,
 * so nobody can use this form to find out which IDs or numbers exist.
 */
export async function requestPasswordReset(formData: FormData) {
  const parsed = z.object({ id: z.string().trim().min(3).max(40), phone: z.string().trim().min(5).max(40) })
    .safeParse({ id: formData.get("id"), phone: formData.get("phone") });
  if (!parsed.success) back("err", "Enter your Student ID and the phone number your teacher has for you.");
  const code = parsed.data.id.toUpperCase();
  const phone = normalizePhone(parsed.data.phone);
  if (!phone) back("err", "Enter an 11-digit mobile number like 01712345678.");

  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim().slice(0, 64);
  const admin = createAdminClient();
  const since = new Date(Date.now() - WINDOW_MS).toISOString();

  const [byId, byIp] = await Promise.all([
    admin.from("login_attempts").select("id", { count: "exact", head: true }).eq("student_code", code).eq("succeeded", false).gte("created_at", since),
    admin.from("login_attempts").select("id", { count: "exact", head: true }).eq("ip", ip).eq("succeeded", false).gte("created_at", since),
  ]);
  if ((byId.count ?? 0) >= 5 || (byIp.count ?? 0) >= 25) back("err", "Too many attempts. Please wait 10 minutes and try again.");

  const { data: p } = await admin.from("profiles").select("id, phone, status").eq("student_code", code).eq("role", "student").maybeSingle();
  const match = !!p && p.status === "active" && normalizePhone(p.phone) === phone;
  if (!match) {
    await admin.from("login_attempts").insert({ student_code: code, ip, succeeded: false });
  } else {
    const { count } = await admin.from("password_reset_requests").select("id", { count: "exact", head: true }).eq("student_id", p.id).eq("status", "open");
    if (!count) await admin.from("password_reset_requests").insert({ student_id: p.id, ip });
  }
  back("ok", "Request sent. If the ID and phone number match, your teacher has been notified and will give you a new password.");
}

/** Teacher: Supabase emails a reset link (it only sends if the address belongs to an account; the answer is always the same). */
export async function requestTeacherReset(formData: FormData) {
  const parsed = z.object({ email: z.string().trim().email().max(200) }).safeParse({ email: formData.get("email") });
  if (!parsed.success) back("err", "Enter a valid email address.");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, { redirectTo: `${proto}://${host}/auth/callback?next=/reset-password` });
  back("ok", "If that email belongs to the teacher account, a reset link has been sent. Open it on this same phone or browser.");
}
