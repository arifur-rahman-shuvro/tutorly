"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { flash, friendly } from "@/lib/flash";

const UUID = z.string().uuid();
const fields = z.object({ name: z.string().trim().min(1, "Enter a group name.").max(80), description: z.string().trim().max(300).optional().transform((v) => v || null) });

export async function createGroup(formData: FormData) {
  const { supabase } = await requireTeacher();
  const p = fields.safeParse({ name: formData.get("name"), description: formData.get("description") || undefined });
  if (!p.success) flash("/teacher/groups", "err", p.error.issues[0].message);
  const { data, error } = await supabase.from("groups").insert(p.data).select("id").single();
  if (error) flash("/teacher/groups", "err", friendly(error));
  revalidatePath("/teacher/groups");
  redirect(`/teacher/groups/${data.id}?ok=${encodeURIComponent("Group created. Add students below.")}`);
}

export async function updateGroup(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const path = `/teacher/groups/${id}`;
  const p = fields.safeParse({ name: formData.get("name"), description: formData.get("description") || undefined });
  if (!p.success) flash(path, "err", p.error.issues[0].message);
  const { error } = await supabase.from("groups").update(p.data).eq("id", id);
  if (error) flash(path, "err", friendly(error));
  revalidatePath(path);
  flash(path, "ok", "Group saved.");
}

export async function toggleArchive(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const archive = formData.get("archive") === "1";
  const { error } = await supabase.from("groups").update({ archived_at: archive ? new Date().toISOString() : null }).eq("id", id);
  if (error) flash(`/teacher/groups/${id}`, "err", friendly(error));
  revalidatePath("/teacher/groups");
  flash(`/teacher/groups/${id}`, "ok", archive ? "Group archived. Its history is kept." : "Group restored.");
}

export async function deleteGroup(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const path = `/teacher/groups/${id}`;
  const [{ count: a }, { count: l }] = await Promise.all([
    supabase.from("assignments").select("id", { count: "exact", head: true }).eq("group_id", id),
    supabase.from("lecture_sessions").select("id", { count: "exact", head: true }).eq("group_id", id),
  ]);
  if ((a ?? 0) > 0 || (l ?? 0) > 0) flash(path, "err", "This group has assigned content or lecture records. Archive it instead so history is kept.");
  const { error } = await supabase.from("groups").delete().eq("id", id);
  if (error) flash(path, "err", friendly(error));
  revalidatePath("/teacher/groups");
  flash("/teacher/groups", "ok", "Group deleted.");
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
  flash(`/teacher/groups/${id}`, "ok", "Removed from the group. Their past results are kept.");
}
