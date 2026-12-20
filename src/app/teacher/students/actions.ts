"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { createAdminClient, studentEmail } from "@/lib/supabase/admin";
import { flash, friendly } from "@/lib/flash";
import { generatePassword } from "@/lib/data";
import { setCredentials, type Credential } from "@/lib/credentials";
import { normalizePhone, PHONE_HELP } from "@/lib/phone";

const UUID = z.string().uuid();
const name = z.string().trim().min(2, "Enter the student's name.").max(120);
const phoneOptional = z.string().trim().max(40).optional().transform((v) => v || null)
  .refine((v) => v === null || normalizePhone(v) !== null, PHONE_HELP).transform((v) => (v === null ? null : normalizePhone(v)));
const email = z.string().trim().max(200).optional().transform((v) => v || null).refine((v) => v === null || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "Enter a valid email address or leave it empty.");
const phone = z.string().trim().min(1, "Enter the student's phone number.").max(40)
  .refine((v) => normalizePhone(v) !== null, PHONE_HELP).transform((v) => normalizePhone(v) as string);

type Ctx = Awaited<ReturnType<typeof requireTeacher>>;

/** Creates the login + profile (+ memberships). Returns the credential or an error message. */
async function createOne(ctx: Ctx, input: { name: string; phone: string | null; guardian: string | null; recoveryEmail?: string | null; password?: string; groupIds: string[] }) {
  const admin = createAdminClient();
  const { data: code, error: codeErr } = await ctx.supabase.rpc("next_student_code");
  if (codeErr || !code) return { error: friendly(codeErr) };
  const password = input.password || generatePassword();

  const { data, error } = await admin.auth.admin.createUser({
    email: studentEmail(code), password, email_confirm: true,
    app_metadata: { role: "student" }, user_metadata: { full_name: input.name },
  });
  if (error || !data.user) return { error: error?.message ?? "Could not create the login." };

  const { error: pErr } = await admin.from("profiles").insert({
    id: data.user.id, role: "student", full_name: input.name, student_code: code, phone: input.phone, guardian_phone: input.guardian, recovery_email: input.recoveryEmail ?? null,
  });
  if (pErr) {
    await admin.auth.admin.deleteUser(data.user.id);
    return { error: pErr.message };
  }
  if (input.groupIds.length) {
    await admin.from("group_members").insert(input.groupIds.map((g) => ({ group_id: g, student_id: data.user!.id })));
  }
  return { credential: { name: input.name, code: code as string, password } satisfies Credential, id: data.user.id };
}

const groupIdsFrom = (fd: FormData) => fd.getAll("groups").map(String).filter((g) => UUID.safeParse(g).success);

export async function createStudent(formData: FormData) {
  const ctx = await requireTeacher();
  const parsed = z.object({ name, phone, guardian: phoneOptional, email, password: z.string().max(100).optional() }).safeParse({
    name: formData.get("name"), phone: String(formData.get("phone") ?? ""), guardian: formData.get("guardian") || undefined, email: formData.get("email") || undefined,
    password: String(formData.get("password") || "") || undefined,
  });
  if (!parsed.success) flash("/teacher/students/new", "err", parsed.error.issues[0].message);
  if (parsed.data.password && parsed.data.password.length < 6) flash("/teacher/students/new", "err", "Password must be at least 6 characters.");

  const res = await createOne(ctx, { name: parsed.data.name, phone: parsed.data.phone, guardian: parsed.data.guardian, recoveryEmail: parsed.data.email, password: parsed.data.password, groupIds: groupIdsFrom(formData) });
  if (res.error || !res.credential) flash("/teacher/students/new", "err", res.error ?? "Could not create the student.");
  await setCredentials([res.credential]);
  revalidatePath("/teacher/students");
  redirect("/teacher/students/credentials");
}

/** One student per line: "Name, phone" or "Name, phone, guardian phone". The phone number is required. */
export async function createStudentsBulk(formData: FormData) {
  const ctx = await requireTeacher();
  const lines = String(formData.get("names") ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) flash("/teacher/students/bulk", "err", "Paste at least one name.");
  // Each student costs ~4 backend calls; hosts like Cloudflare Workers (free) cap one request at 50.
  if (lines.length > 10) flash("/teacher/students/bulk", "err", "Add up to 10 students at a time. Submit again for the next batch.");
  const groupIds = groupIdsFrom(formData);

  const done: Credential[] = [];
  const failed: string[] = [];
  for (const line of lines) {
    const [n, p, g] = line.split(",").map((x) => x.trim());
    const ph = normalizePhone(p), gu = g ? normalizePhone(g) : null;
    if (!n || n.length < 2 || !ph || (g && !gu)) { failed.push(`${n || line} (needs name and a valid phone)`); continue; }
    const res = await createOne(ctx, { name: n.slice(0, 120), phone: ph, guardian: gu, groupIds });
    if (res.credential) done.push(res.credential); else failed.push(n);
  }
  if (!done.length) flash("/teacher/students/bulk", "err", "No students were created.");
  await setCredentials(done);
  revalidatePath("/teacher/students");
  redirect("/teacher/students/credentials" + (failed.length ? `?err=${encodeURIComponent("Not created: " + failed.join("; ").slice(0, 150))}` : ""));
}

export async function updateStudent(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const path = `/teacher/students/${id}`;
  const parsed = z.object({ name, phone, guardian: phoneOptional, email }).safeParse({
    name: formData.get("name"), phone: String(formData.get("phone") ?? ""), guardian: formData.get("guardian") || undefined, email: formData.get("email") || undefined,
  });
  if (!parsed.success) flash(path, "err", parsed.error.issues[0].message);
  const { error } = await supabase.from("profiles").update({ full_name: parsed.data.name, phone: parsed.data.phone, guardian_phone: parsed.data.guardian, recovery_email: parsed.data.email }).eq("id", id);
  if (error) flash(path, "err", friendly(error));
  revalidatePath(path);
  flash(path, "ok", "Profile saved.");
}

export async function setStudentGroups(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const path = `/teacher/students/${id}`;
  const want = new Set(groupIdsFrom(formData));
  const { data: rows } = await supabase.from("group_members").select("group_id, left_at").eq("student_id", id);
  const current = new Map((rows ?? []).map((r) => [r.group_id as string, r.left_at as string | null]));

  for (const g of want) {
    if (!current.has(g)) await supabase.from("group_members").insert({ group_id: g, student_id: id });
    else if (current.get(g)) await supabase.from("group_members").update({ left_at: null, joined_at: new Date().toISOString() }).match({ group_id: g, student_id: id });
  }
  for (const [g, left] of current) {
    if (!want.has(g) && !left) await supabase.from("group_members").update({ left_at: new Date().toISOString() }).match({ group_id: g, student_id: id });
  }
  revalidatePath(path);
  flash(path, "ok", "Groups updated.");
}

async function applyPassword(studentId: string, password: string) {
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(studentId, { password });
  return error?.message;
}

export async function resetPassword(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const custom = String(formData.get("password") ?? "").trim();
  if (custom && custom.length < 6) flash(`/teacher/students/${id}`, "err", "Password must be at least 6 characters.");
  const { data: p } = await supabase.from("profiles").select("full_name, student_code, status").eq("id", id).eq("role", "student").maybeSingle();
  if (!p || p.status === "removed") flash("/teacher/students", "err", "Student not found.");
  const password = custom || generatePassword();
  const err = await applyPassword(id, password);
  if (err) flash(`/teacher/students/${id}`, "err", err);
  await supabase.rpc("log_audit", { p_action: "student.password_reset", p_entity: "student", p_entity_id: id, p_details: { student_code: p.student_code } });
  await setCredentials([{ name: p.full_name, code: p.student_code, password }]);
  await supabase.from("password_reset_requests").update({ status: "done", handled_at: new Date().toISOString() }).eq("student_id", id).eq("status", "open");
  redirect("/teacher/students/credentials");
}

export async function setStatus(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const active = formData.get("to") === "active";
  const path = `/teacher/students/${id}`;
  const admin = createAdminClient();

  const { data: p } = await supabase.from("profiles").select("status").eq("id", id).eq("role", "student").maybeSingle();
  if (!p || p.status === "removed") flash("/teacher/students", "err", "Student not found.");

  const { error } = await supabase.from("profiles").update({ status: active ? "active" : "inactive", deactivated_at: active ? null : new Date().toISOString() }).eq("id", id);
  if (error) flash(path, "err", friendly(error));
  // Login block: profile flag (enforced by RLS on every request) plus an auth-level ban.
  await admin.auth.admin.updateUserById(id, { ban_duration: active ? "none" : "876000h" });
  revalidatePath("/teacher", "layout");
  flash(path, "ok", active ? "Student reactivated. They can log in again." : "Student deactivated. Their results and history are kept.");
}

async function wipeFiles(studentId: string) {
  const admin = createAdminClient();
  const { data } = await admin.storage.from("attachments").list(studentId, { limit: 1000 });
  const paths = (data ?? []).map((f) => `${studentId}/${f.name}`);
  if (paths.length) await admin.storage.from("attachments").remove(paths);
}

/** Removes personal data and the login, keeps scores as "Former student". */
export async function removePersonalData(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const path = `/teacher/students/${id}`;
  const { data: p } = await supabase.from("profiles").select("student_code").eq("id", id).eq("role", "student").maybeSingle();
  if (!p) flash("/teacher/students", "err", "Student not found.");
  if (String(formData.get("confirm") ?? "").trim().toUpperCase() !== p.student_code) flash(path, "err", "Type the Student ID exactly to confirm.");

  await supabase.rpc("log_audit", { p_action: "student.personal_data_removed", p_entity: "student", p_entity_id: id, p_details: { student_code: p.student_code } });
  const admin = createAdminClient();
  await wipeFiles(id);
  await admin.from("problems").update({ image_path: null }).eq("student_id", id);
  await admin.from("homework_submissions").update({ image_paths: [] }).eq("student_id", id);
  await admin.from("notifications").delete().eq("user_id", id);
  await admin.from("push_subscriptions").delete().eq("user_id", id);
  await admin.from("group_members").update({ left_at: new Date().toISOString() }).eq("student_id", id).is("left_at", null);
  await admin.from("profiles").update({ full_name: "Former student", phone: null, guardian_phone: null, recovery_email: null, status: "removed", deactivated_at: new Date().toISOString() }).eq("id", id);
  await admin.auth.admin.updateUserById(id, { ban_duration: "876000h", password: generatePassword(24) });
  await admin.rpc("log_activity", { p_actor: null, p_action: "delete", p_summary: `Personal data removed for ${p.student_code}`, p_link: null }).then(() => {}, () => {});
  revalidatePath("/teacher", "layout");
  flash("/teacher/students?status=all", "ok", `Personal data removed. Results remain as "Former student".`);
}

/** Deletes the student and ALL their academic records. */
export async function eraseStudent(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const path = `/teacher/students/${id}`;
  const { data: p } = await supabase.from("profiles").select("student_code").eq("id", id).eq("role", "student").maybeSingle();
  if (!p) flash("/teacher/students", "err", "Student not found.");
  if (String(formData.get("confirm") ?? "").trim().toUpperCase() !== p.student_code) flash(path, "err", "Type the Student ID exactly to confirm.");

  await supabase.rpc("log_audit", { p_action: "student.erased", p_entity: "student", p_entity_id: null, p_details: { student_code: p.student_code } });
  const admin = createAdminClient();
  await wipeFiles(id);
  const { error } = await admin.auth.admin.deleteUser(id); // profile and all records cascade
  if (error) flash(path, "err", error.message);
  revalidatePath("/teacher", "layout");
  flash("/teacher/students", "ok", `${p.student_code} and all of their records were permanently deleted.`);
}
