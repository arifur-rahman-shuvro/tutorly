"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { flash, friendly } from "@/lib/flash";

const UUID = z.string().uuid();
const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);
const dateOpt = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date.").optional().or(z.literal("")).transform((v) => v || null);
const fields = z.object({
  name: z.string().trim().min(1, "Enter a batch name.").max(80),
  description: opt(300), subject: opt(80), schedule_note: opt(200), starts_on: dateOpt, ends_on: dateOpt,
}).refine((v) => !v.starts_on || !v.ends_on || v.ends_on >= v.starts_on, { message: "End date must be after the start date.", path: ["ends_on"] });
const raw = (f: FormData) => ({
  name: f.get("name"), description: f.get("description") || undefined, subject: f.get("subject") || undefined,
  schedule_note: f.get("schedule_note") || undefined, course_id: f.get("course_id") || undefined, starts_on: f.get("starts_on") || undefined, ends_on: f.get("ends_on") || undefined,
});

export async function createGroup(formData: FormData) {
  const { supabase } = await requireTeacher();
  const p = fields.safeParse(raw(formData));
  if (!p.success) flash("/teacher/groups", "err", p.error.issues[0].message);
  const { data, error } = await supabase.from("groups").insert(p.data).select("id").single();
  if (error) flash("/teacher/groups", "err", friendly(error));
  revalidatePath("/teacher/groups");
  redirect(`/teacher/groups/${data.id}?ok=${encodeURIComponent("Batch created. Add students below.")}`);
}

export async function updateGroup(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const path = `/teacher/groups/${id}`;
  const p = fields.safeParse(raw(formData));
  if (!p.success) flash(path, "err", p.error.issues[0].message);
  const { error } = await supabase.from("groups").update(p.data).eq("id", id);
  if (error) flash(path, "err", friendly(error));
  const selectedCourses = [...new Set(formData.getAll("courses").map(String).filter((v) => UUID.safeParse(v).success))];
  const { error: coursesError } = await supabase.rpc("set_batch_courses", { p_group: id, p_courses: selectedCourses });
  if (coursesError) flash(path, "err", friendly(coursesError));
  revalidatePath(path);
  flash(path, "ok", "Batch saved.");
}

export async function toggleArchive(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const archive = formData.get("archive") === "1";
  const { error } = await supabase.from("groups").update({ archived_at: archive ? new Date().toISOString() : null }).eq("id", id);
  if (error) flash(`/teacher/groups/${id}`, "err", friendly(error));
  revalidatePath("/teacher/groups");
  flash(`/teacher/groups/${id}`, "ok", archive ? "Batch archived. Its history is kept." : "Batch restored.");
}

export async function deleteGroup(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const path = `/teacher/groups/${id}`;
  const [{ count: a }, { count: l }, { count: h }] = await Promise.all([
    supabase.from("assignments").select("id", { count: "exact", head: true }).eq("group_id", id),
    supabase.from("lecture_sessions").select("id", { count: "exact", head: true }).eq("group_id", id),
    supabase.from("batch_enrollments").select("id", { count: "exact", head: true }).eq("group_id", id),
  ]);
  if ((a ?? 0) > 0 || (l ?? 0) > 0 || (h ?? 0) > 0) flash(path, "err", "This batch has students, assigned content or lecture records. Archive it instead so history is kept.");
  const { error } = await supabase.from("groups").delete().eq("id", id);
  if (error) flash(path, "err", friendly(error));
  revalidatePath("/teacher/groups");
  flash("/teacher/groups", "ok", "Batch deleted.");
}

export async function addMembers(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const path = `/teacher/groups/${id}`;
  const students = formData.getAll("students").map(String).filter((s) => UUID.safeParse(s).success);
  if (!students.length) flash(path, "err", "Select at least one student.");
  for (const s of students) {
    const { data: row } = await supabase.from("group_members").select("left_at").match({ group_id: id, student_id: s }).maybeSingle();
    if (!row) await supabase.from("group_members").insert({ group_id: id, student_id: s });
    else if (row.left_at) await supabase.from("group_members").update({ left_at: null, joined_at: new Date().toISOString() }).match({ group_id: id, student_id: s });
  }
  revalidatePath(path);
  flash(path, "ok", `${students.length} student${students.length === 1 ? "" : "s"} added.`);
}

export async function removeMember(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const student = UUID.parse(formData.get("student"));
  const { error } = await supabase.from("group_members").update({ left_at: new Date().toISOString() }).match({ group_id: id, student_id: student }).is("left_at", null);
  if (error) flash(`/teacher/groups/${id}`, "err", friendly(error));
  revalidatePath(`/teacher/groups/${id}`);
  flash(`/teacher/groups/${id}`, "ok", "Removed from the batch. Their past results are kept.");
}

export async function transferMember(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const student = UUID.parse(formData.get("student"));
  const to = UUID.safeParse(formData.get("to"));
  const path = `/teacher/groups/${id}`;
  if (!to.success) flash(path, "err", "Choose the batch to move the student to.");
  const { error } = await supabase.rpc("transfer_student", { p_student: student, p_from: id, p_to: to.data });
  if (error) flash(path, "err", friendly(error));
  revalidatePath(path);
  flash(path, "ok", "Student transferred. Past results and history stay with the student.");
}
