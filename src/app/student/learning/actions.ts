"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStudent } from "@/lib/auth";
import { flash, friendly } from "@/lib/flash";

const UUID = z.string().uuid();
const backTo = (f: FormData, fallback: string) => {
  const b = String(f.get("back") ?? "");
  return b.startsWith("/student/") && !b.startsWith("//") ? b : fallback;
};

export async function toggleBookmark(formData: FormData) {
  const { supabase, user } = await requireStudent();
  const id = UUID.parse(formData.get("resource"));
  const back = backTo(formData, "/student/library");
  const { error } = formData.get("on") === "1"
    ? await supabase.from("bookmarks").upsert({ student_id: user.id, resource_id: id }, { onConflict: "student_id,resource_id", ignoreDuplicates: true })
    : await supabase.from("bookmarks").delete().match({ student_id: user.id, resource_id: id });
  if (error) flash(back, "err", friendly(error));
  revalidatePath("/student/library"); revalidatePath("/student/learning");
  redirect(back);
}

export async function saveTopicNote(formData: FormData) {
  const { supabase, user } = await requireStudent();
  const topic = UUID.parse(formData.get("topic"));
  const back = backTo(formData, "/student/syllabus");
  const note = String(formData.get("note") ?? "").trim().slice(0, 2000);
  const needs = formData.get("needs_revision") === "on";
  const { error } = note || needs
    ? await supabase.from("student_topic_notes").upsert({ student_id: user.id, topic_id: topic, note: note || null, needs_revision: needs, updated_at: new Date().toISOString() }, { onConflict: "student_id,topic_id" })
    : await supabase.from("student_topic_notes").delete().match({ student_id: user.id, topic_id: topic });
  if (error) flash(back, "err", friendly(error));
  revalidatePath("/student/syllabus"); revalidatePath("/student/learning");
  flash(back, "ok", "Saved.");
}
