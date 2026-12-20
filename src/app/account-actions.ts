"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireTeacher, requireStudent } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { flash, friendly } from "@/lib/flash";

const UUID = z.string().uuid();

export async function markAllRead(formData: FormData) {
  const supabase = await createClient();
  const base = String(formData.get("base")) === "/teacher" ? "/teacher" : "/student";
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).is("read_at", null);
  revalidatePath(`${base}/notifications`);
  flash(`${base}/notifications`, "ok", "All marked as read.");
}

const baseOf = (v: FormDataEntryValue | null) => (String(v) === "/teacher" ? "/teacher" : "/student");

/** Mark one notification read (owner only, enforced by RLS and the user_id filter). */
export async function markOneRead(formData: FormData) {
  const supabase = await createClient();
  const id = UUID.parse(formData.get("id"));
  const base = baseOf(formData.get("base"));
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id).eq("user_id", user.id).is("read_at", null);
  revalidatePath("/", "layout");
  redirect(String(formData.get("back") ?? "").startsWith(`${base}/notifications`) ? String(formData.get("back")) : `${base}/notifications`);
}

export async function deleteNotification(formData: FormData) {
  const supabase = await createClient();
  const id = UUID.parse(formData.get("id"));
  const base = baseOf(formData.get("base"));
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  await supabase.from("notifications").delete().eq("id", id).eq("user_id", user.id);
  revalidatePath("/", "layout");
  redirect(String(formData.get("back") ?? "").startsWith(`${base}/notifications`) ? String(formData.get("back")) : `${base}/notifications`);
}

/** scope "read" removes only notifications already read; "all" clears the whole history. */
export async function clearNotifications(formData: FormData) {
  const supabase = await createClient();
  const base = baseOf(formData.get("base"));
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  let q = supabase.from("notifications").delete().eq("user_id", user.id);
  if (String(formData.get("scope")) === "read") q = q.not("read_at", "is", null);
  await q;
  revalidatePath("/", "layout");
  flash(`${base}/notifications`, "ok", String(formData.get("scope")) === "read" ? "Read notifications cleared." : "Notification history cleared.");
}

/** Marks one notification read and sends the user to the item. */
export async function openNotification(formData: FormData) {
  const supabase = await createClient();
  const id = UUID.parse(formData.get("id"));
  const base = String(formData.get("base")) === "/teacher" ? "/teacher" : "/student";
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id).eq("user_id", user.id).select("link").maybeSingle();
  const link = data?.link;
  redirect(link && link.startsWith(base + "/") || link === base ? link! : `${base}/notifications`);
}

export async function changePassword(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const base = String(formData.get("base")) === "/teacher" ? "/teacher" : "/student";
  const path = `${base}/settings`;
  if (!user?.email) flash("/login", "err", "Please log in again.");
  const parsed = z.object({
    current: z.string().min(1, "Enter your current password."),
    next: z.string().min(8, "New password must be at least 8 characters.").max(100),
    confirm: z.string(),
  }).refine((v) => v.next === v.confirm, { message: "The new passwords do not match.", path: ["confirm"] })
    .safeParse({ current: formData.get("current"), next: formData.get("next"), confirm: formData.get("confirm") });
  if (!parsed.success) flash(path, "err", parsed.error.issues[0].message);

  // Re-verify the current password so a stolen, unlocked session cannot silently change it.
  const check = await supabase.auth.signInWithPassword({ email: user!.email!, password: parsed.data.current });
  if (check.error) flash(path, "err", "Your current password is wrong.");
  const { error } = await supabase.auth.updateUser({ password: parsed.data.next });
  if (error) flash(path, "err", error.message);
  flash(path, "ok", "Password changed.");
}

export async function saveTeacherSettings(formData: FormData) {
  const { supabase, user } = await requireTeacher();
  const parsed = z.object({
    full_name: z.string().trim().min(2).max(120),
    tuition_name: z.string().trim().min(1).max(80),
    duration: z.coerce.number().int().min(1).max(600),
    negative: z.coerce.number().min(0).max(1),
    visibility: z.enum(["hidden", "score", "full"]),
  }).safeParse({
    full_name: formData.get("full_name"), tuition_name: formData.get("tuition_name"), duration: formData.get("duration"),
    negative: formData.get("negative"), visibility: formData.get("visibility"),
  });
  if (!parsed.success) flash("/teacher/settings", "err", "Please check the values you entered.");
  const v = parsed.data;
  const [a, b] = await Promise.all([
    supabase.from("profiles").update({ full_name: v.full_name }).eq("id", user.id),
    supabase.from("settings").update({ tuition_name: v.tuition_name, default_duration_minutes: v.duration, default_negative_marks: v.negative, default_result_visibility: v.visibility }).eq("id", 1),
  ]);
  if (a.error || b.error) flash("/teacher/settings", "err", friendly(a.error ?? b.error));
  revalidatePath("/teacher", "layout");
  flash("/teacher/settings", "ok", "Settings saved.");
}

/** After the emailed link: the person already proved control of the email, so no current password is asked. */
export async function setNewPassword(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) flash("/login/forgot", "err", "That link has expired. Ask for a new one.");
  const parsed = z.object({ next: z.string().min(8, "New password must be at least 8 characters.").max(100), confirm: z.string() })
    .refine((v) => v.next === v.confirm, { message: "The new passwords do not match.", path: ["confirm"] })
    .safeParse({ next: formData.get("next"), confirm: formData.get("confirm") });
  if (!parsed.success) flash("/reset-password", "err", parsed.error.issues[0].message);
  const { error } = await supabase.auth.updateUser({ password: parsed.data.next });
  if (error) flash("/reset-password", "err", error.message);
  const role = (user!.app_metadata as { role?: string } | undefined)?.role;
  flash(role === "teacher" ? "/teacher/settings" : "/student/settings", "ok", "Password changed.");
}

/** A student saves or clears the email that password-reset codes are sent to. */
export async function saveRecoveryEmail(formData: FormData) {
  const { user } = await requireStudent();
  const raw = String(formData.get("email") ?? "").trim();
  const parsed = z.string().max(200).refine((v) => v === "" || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "Enter a valid email address.").safeParse(raw);
  if (!parsed.success) flash("/student/settings", "err", parsed.error.issues[0].message);
  const admin = createAdminClient();
  const { error } = await admin.from("profiles").update({ recovery_email: parsed.data || null }).eq("id", user.id);
  if (error) flash("/student/settings", "err", friendly(error));
  flash("/student/settings", "ok", parsed.data ? "Recovery email saved." : "Recovery email removed.");
}
