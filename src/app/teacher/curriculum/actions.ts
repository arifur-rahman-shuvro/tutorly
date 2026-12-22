"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { flash, friendly } from "@/lib/flash";
import { parseOutline } from "@/lib/outline";

const UUID = z.string().uuid();
const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);
const courseFields = z.object({ name: z.string().trim().min(1, "Enter a course name.").max(120), subject: opt(80), description: opt(500) });
const raw = (f: FormData) => ({ name: f.get("name"), subject: f.get("subject") || undefined, description: f.get("description") || undefined });

export async function createCourse(formData: FormData) {
  const { supabase } = await requireTeacher();
  const p = courseFields.safeParse(raw(formData));
  if (!p.success) flash("/teacher/curriculum", "err", p.error.issues[0].message);
  const { data, error } = await supabase.from("courses").insert(p.data).select("id").single();
  if (error) flash("/teacher/curriculum", "err", friendly(error));
  revalidatePath("/teacher/curriculum");
  redirect(`/teacher/curriculum/${data.id}?ok=${encodeURIComponent("Course created. Paste or add chapters below.")}`);
}

export async function updateCourse(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const path = `/teacher/curriculum/${id}`;
  const p = courseFields.safeParse(raw(formData));
  if (!p.success) flash(path, "err", p.error.issues[0].message);
  const { error } = await supabase.from("courses").update(p.data).eq("id", id);
  if (error) flash(path, "err", friendly(error));
  revalidatePath(path);
  flash(path, "ok", "Course saved.");
}

export async function deleteCourse(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const path = `/teacher/curriculum/${id}`;
  const [{ count: legacyCount }, { count: batchCount }] = await Promise.all([
    supabase.from("groups").select("id", { count: "exact", head: true }).eq("course_id", id),
    supabase.from("batch_courses").select("group_id", { count: "exact", head: true }).eq("course_id", id),
  ]);
  if ((legacyCount ?? 0) > 0 || (batchCount ?? 0) > 0) flash(path, "err", "A batch uses this course. Remove it from every batch first.");
  const { error } = await supabase.from("courses").delete().eq("id", id);
  if (error) flash(path, "err", friendly(error));
  revalidatePath("/teacher/curriculum");
  flash("/teacher/curriculum", "ok", "Course deleted.");
}

/** Adds chapters/topics from a pasted outline after the existing ones. */
export async function importOutline(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const path = `/teacher/curriculum/${id}`;
  const text = String(formData.get("outline") ?? "").slice(0, 20000);
  const chapters = parseOutline(text);
  if (!chapters.length) flash(path, "err", "Paste at least one chapter.");
  if (chapters.length > 60 || chapters.some((c) => c.topics.length > 80)) flash(path, "err", "Too many items. Paste up to 60 chapters at a time.");
  const { data: last } = await supabase.from("chapters").select("position").eq("course_id", id).order("position", { ascending: false }).limit(1);
  let pos = (last?.[0]?.position ?? -1) + 1;
  const { data: rows, error } = await supabase.from("chapters")
    .insert(chapters.map((c) => ({ course_id: id, title: c.title.slice(0, 160), position: pos++ }))).select("id, position");
  if (error || !rows) flash(path, "err", friendly(error));
  const byPos = new Map(rows!.map((r) => [r.position, r.id]));
  const topics = chapters.flatMap((c, i) => c.topics.map((t, k) => ({ chapter_id: byPos.get(pos - chapters.length + i)!, title: t.slice(0, 200), position: k })));
  if (topics.length) {
    const { error: e2 } = await supabase.from("topics").insert(topics);
    if (e2) flash(path, "err", friendly(e2));
  }
  revalidatePath(path);
  flash(path, "ok", `${chapters.length} chapter${chapters.length === 1 ? "" : "s"} and ${topics.length} topic${topics.length === 1 ? "" : "s"} added.`);
}

export async function addTopic(formData: FormData) {
  const { supabase } = await requireTeacher();
  const course = UUID.parse(formData.get("course"));
  const chapter = UUID.parse(formData.get("chapter"));
  const title = z.string().trim().min(1).max(200).safeParse(formData.get("title"));
  const path = `/teacher/curriculum/${course}`;
  if (!title.success) flash(path, "err", "Enter a topic.");
  const { data: last } = await supabase.from("topics").select("position").eq("chapter_id", chapter).order("position", { ascending: false }).limit(1);
  const { error } = await supabase.from("topics").insert({ chapter_id: chapter, title: title.data, position: (last?.[0]?.position ?? -1) + 1 });
  if (error) flash(path, "err", friendly(error));
  revalidatePath(path);
  flash(path, "ok", "Topic added.");
}

export async function renameItem(formData: FormData) {
  const { supabase } = await requireTeacher();
  const course = UUID.parse(formData.get("course"));
  const id = UUID.parse(formData.get("id"));
  const kind = formData.get("kind") === "chapter" ? "chapters" : "topics";
  const title = z.string().trim().min(1, "Enter a title.").max(kind === "chapters" ? 160 : 200).safeParse(formData.get("title"));
  const path = `/teacher/curriculum/${course}`;
  if (!title.success) flash(path, "err", title.error.issues[0].message);
  const { error } = await supabase.from(kind).update({ title: title.data }).eq("id", id);
  if (error) flash(path, "err", friendly(error));
  revalidatePath(path);
  flash(path, "ok", "Saved.");
}

export async function deleteItem(formData: FormData) {
  const { supabase } = await requireTeacher();
  const course = UUID.parse(formData.get("course"));
  const id = UUID.parse(formData.get("id"));
  const kind = formData.get("kind") === "chapter" ? "chapters" : "topics";
  const path = `/teacher/curriculum/${course}`;
  const { error } = await supabase.from(kind).delete().eq("id", id);
  if (error) flash(path, "err", friendly(error));
  revalidatePath(path);
  flash(path, "ok", "Deleted.");
}

/** Mark a topic covered / not covered for a batch. */
export async function toggleTopic(formData: FormData) {
  const { supabase } = await requireTeacher();
  const group = UUID.parse(formData.get("group"));
  const topic = UUID.parse(formData.get("topic"));
  const covered = formData.get("covered") === "1";
  const path = `/teacher/groups/${group}`;
  const { error } = covered
    ? await supabase.from("topic_progress").upsert({ group_id: group, topic_id: topic, covered_on: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }) })
    : await supabase.from("topic_progress").delete().match({ group_id: group, topic_id: topic });
  if (error) flash(path, "err", friendly(error));
  revalidatePath(path);
  revalidatePath("/student/syllabus");
  redirect(path + "#syllabus");
}
