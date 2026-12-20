"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { normalizePhone } from "@/lib/phone";
import { mailConfigured, sendMail } from "@/lib/mail";
import { OTP_COOLDOWN_MS, OTP_MAX_ATTEMPTS, OTP_TTL_MS, hashCode, maskEmail, newCode, newSalt, safeEqual } from "@/lib/otp";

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
    if (!count) {
      await admin.from("password_reset_requests").insert({ student_id: p.id, ip });
      await admin.rpc("notify_teacher", { p_kind: "reset", p_title: `Password reset: ${code} asked for a new password`, p_link: "/teacher" });
    }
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

function clientIp(h: Headers) {
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim().slice(0, 64);
}

/** Step 1: email a 6-digit code to the student's recovery email (if one is saved). The answer is the same either way. */
export async function sendResetCode(formData: FormData) {
  const parsed = z.object({ id: z.string().trim().min(3).max(40) }).safeParse({ id: formData.get("id") });
  if (!parsed.success) back("err", "Enter your Student ID.");
  if (!mailConfigured()) back("err", "Email codes are not set up yet. Use the phone number option instead.");
  const code = parsed.data.id.toUpperCase();
  const admin = createAdminClient();
  const ip = clientIp(await headers());
  const since = new Date(Date.now() - WINDOW_MS).toISOString();
  const { count: byIp } = await admin.from("login_attempts").select("id", { count: "exact", head: true }).eq("ip", ip).eq("succeeded", false).gte("created_at", since);
  if ((byIp ?? 0) >= 25) back("err", "Too many attempts. Please wait 10 minutes and try again.");
  await admin.from("login_attempts").insert({ student_code: code, ip, succeeded: false }); // counts toward the IP limit

  const { data: p } = await admin.from("profiles").select("id, status, recovery_email, full_name").eq("student_code", code).eq("role", "student").maybeSingle();
  if (p && p.status === "active" && p.recovery_email) {
    const { data: old } = await admin.from("password_reset_codes").select("created_at").eq("student_id", p.id).maybeSingle();
    const tooSoon = old && Date.now() - new Date(old.created_at).getTime() < OTP_COOLDOWN_MS;
    if (!tooSoon) {
      const otp = newCode();
      const salt = newSalt();
      await admin.from("password_reset_codes").upsert({
        student_id: p.id, code_hash: await hashCode(otp, salt), salt, attempts: 0,
        expires_at: new Date(Date.now() + OTP_TTL_MS).toISOString(), created_at: new Date().toISOString(),
      });
      await sendMail(p.recovery_email, "Your Tutorly password reset code",
        `Hello ${p.full_name},\n\nYour password reset code is ${otp}\nIt works for 10 minutes. If you did not ask for it, ignore this email.`);
    }
  }
  redirect(`/login/forgot/verify?id=${encodeURIComponent(code)}&ok=${encodeURIComponent("If a recovery email is saved for this ID, we sent a 6-digit code to it. It works for 10 minutes.")}`);
}

/** Step 2: check the code and set the new password. */
export async function resetWithCode(formData: FormData) {
  const parsed = z.object({
    id: z.string().trim().min(3).max(40),
    otp: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code."),
    next: z.string().min(8, "New password must be at least 8 characters.").max(100),
    confirm: z.string(),
  }).refine((v) => v.next === v.confirm, { message: "The new passwords do not match.", path: ["confirm"] })
    .safeParse({ id: formData.get("id"), otp: formData.get("otp"), next: formData.get("next"), confirm: formData.get("confirm") });
  const id = String(formData.get("id") ?? "").trim().toUpperCase();
  const to = (kind: "ok" | "err", m: string): never => redirect(`/login/forgot/verify?id=${encodeURIComponent(id)}&${kind}=${encodeURIComponent(m)}`);
  if (!parsed.success) return to("err", parsed.error.issues[0].message);

  const admin = createAdminClient();
  const { data: p } = await admin.from("profiles").select("id, status").eq("student_code", id).eq("role", "student").maybeSingle();
  const { data: row } = p ? await admin.from("password_reset_codes").select("*").eq("student_id", p.id).maybeSingle() : { data: null };
  const wrong = "That code is wrong or has expired. Ask for a new one.";
  if (!p || p.status !== "active" || !row || new Date(row.expires_at).getTime() < Date.now() || row.attempts >= OTP_MAX_ATTEMPTS) return to("err", wrong);

  const ok = safeEqual(await hashCode(parsed.data.otp, row.salt), row.code_hash);
  if (!ok) {
    await admin.from("password_reset_codes").update({ attempts: row.attempts + 1 }).eq("student_id", p.id);
    return to("err", wrong);
  }
  const { error } = await admin.auth.admin.updateUserById(p.id, { password: parsed.data.next });
  if (error) return to("err", "Could not change the password. Try again.");
  await admin.from("password_reset_codes").delete().eq("student_id", p.id);
  redirect("/login?ok=" + encodeURIComponent("Password changed. Log in with your new password."));
}
