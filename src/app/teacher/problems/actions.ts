"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { flash, friendly } from "@/lib/flash";
import { uploadImage } from "@/lib/images";

const UUID = z.string().uuid();

export async function replyProblem(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const studentId = UUID.parse(formData.get("student"));
  const back = `/teacher/problems/${id}`;
  const body = z.string().trim().min(1, "Write a reply.").max(4000).safeParse(String(formData.get("body") ?? ""));
  if (!body.success) flash(back, "err", body.error.issues[0].message);
  // Reply images live in the student's folder so the student's storage policy lets them see it.
  const up = await uploadImage(supabase, studentId, formData.get("image"));
  if (up.error) flash(back, "err", up.error);
  const { error } = await supabase.from("problem_replies").insert({ problem_id: id, body: body.data!, image_path: up.path ?? null });
  if (error) flash(back, "err", friendly(error));
  revalidatePath("/teacher/problems");
  flash(back, "ok", "Reply sent. The student was notified.");
}

export async function setProblemState(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const action = String(formData.get("action"));
  const patch =
    action === "archive" ? { archived_at: new Date().toISOString() }
    : action === "unarchive" ? { archived_at: null }
    : action === "pending" ? { status: "pending", answered_at: null }
    : { status: "answered", answered_at: new Date().toISOString() };
  const { error } = await supabase.from("problems").update(patch).eq("id", id);
  if (error) flash(`/teacher/problems/${id}`, "err", friendly(error));
  revalidatePath("/teacher/problems");
  flash(`/teacher/problems/${id}`, "ok", "Updated.");
}
