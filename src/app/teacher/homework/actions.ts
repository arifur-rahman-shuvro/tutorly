"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { flash, friendly } from "@/lib/flash";
import { syncAssignments } from "@/lib/assign";
import { fromLocalInput } from "@/lib/time";

const UUID = z.string().uuid();
const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);

const schema = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(160),
  description: opt(4000), subject: opt(80), topic: opt(120),
  reference_url: opt(500).refine((v) => v === null || /^https:\/\/\S+$/i.test(v), "The reference link must start with https://"),
});

export async function saveHomework(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = String(formData.get("id") || "");
  const back = id ? `/teacher/homework/${id}` : "/teacher/homework/new";
  const p = schema.safeParse({
    title: formData.get("title"), description: formData.get("description") || undefined, subject: formData.get("subject") || undefined,
    topic: formData.get("topic") || undefined, reference_url: formData.get("reference_url") || undefined,
  });
  if (!p.success) flash(back, "err", p.error.issues[0].message);

  const row = {
    ...p.data,
    deadline: fromLocalInput(formData.get("deadline")),
    allow_text: true,
    allow_images: formData.get("allow_images") === "on",
    allow_resubmit: formData.get("allow_resubmit") === "on",
  };
  let itemId = id;
  if (id) {
    const { error } = await supabase.from("homework").update(row).eq("id", id);
    if (error) flash(back, "err", friendly(error));
  } else {
    const { data, error } = await supabase.from("homework").insert(row).select("id").single();
    if (error) flash(back, "err", friendly(error));
    itemId = data!.id;
  }
  const sync = await syncAssignments(supabase, "homework_id", itemId, formData.getAll("targets"));
  if (sync.error) flash(`/teacher/homework/${itemId}`, "err", sync.error);
  revalidatePath("/teacher/homework");
  flash(`/teacher/homework/${itemId}`, "ok", id ? "Homework saved." : "Homework assigned. Students were notified.");
}

export async function deleteHomework(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const { error } = await supabase.from("homework").delete().eq("id", id);
  if (error) flash(`/teacher/homework/${id}`, "err", friendly(error));
  revalidatePath("/teacher/homework");
  redirect("/teacher/homework?ok=" + encodeURIComponent("Homework deleted along with its submissions."));
}

export async function reviewSubmission(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("submission"));
  const hw = UUID.parse(formData.get("homework"));
  const feedback = z.string().trim().max(3000).parse(String(formData.get("feedback") ?? ""));
  const { error } = await supabase.from("homework_submissions").update({ status: "reviewed", feedback: feedback || null, reviewed_at: new Date().toISOString() }).eq("id", id);
  if (error) flash(`/teacher/homework/${hw}`, "err", friendly(error));
  revalidatePath(`/teacher/homework/${hw}`);
  flash(`/teacher/homework/${hw}`, "ok", "Feedback saved and the student was notified.");
}
