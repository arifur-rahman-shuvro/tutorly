"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStudent } from "@/lib/auth";
import { flash, friendly } from "@/lib/flash";
import { uploadImage } from "@/lib/images";

export async function askProblem(formData: FormData) {
  const { supabase, user } = await requireStudent();
  const body = z.string().trim().min(3, "Describe your question.").max(4000).safeParse(String(formData.get("body") ?? ""));
  if (!body.success) flash("/student/problems/new", "err", body.error.issues[0].message);
  const subject = String(formData.get("subject") ?? "").trim().slice(0, 80) || null;
  const up = await uploadImage(supabase, user.id, formData.get("image"));
  if (up.error) flash("/student/problems/new", "err", up.error);
  const { data, error } = await supabase.from("problems").insert({ student_id: user.id, subject, body: body.data!, image_path: up.path ?? null }).select("id").single();
  if (error) flash("/student/problems/new", "err", friendly(error));
  redirect(`/student/problems/${data!.id}?ok=` + encodeURIComponent("Question sent to your teacher."));
}
