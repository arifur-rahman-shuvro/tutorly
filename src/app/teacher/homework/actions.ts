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

/** "Method | 6" lines -> [{criterion, max}] */
function parseRubric(text: string): { criterion: string; max: number }[] | string {
  const out: { criterion: string; max: number }[] = [];
  for (const line of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const m = /^(.+?)\s*\|\s*(\d+(?:\.\d+)?)$/.exec(line);
    if (!m || Number(m[2]) <= 0) return `Rubric line "${line.slice(0, 40)}" should look like: Method | 6`;
    out.push({ criterion: m[1].trim().slice(0, 80), max: Number(m[2]) });
  }
  return out.length > 12 ? "A rubric can have up to 12 criteria." : out;
}

export async function saveHomework(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = String(formData.get("id") || "");
  const back = id ? `/teacher/homework/${id}` : "/teacher/homework/new";
  const p = schema.safeParse({
    title: formData.get("title"), description: formData.get("description") || undefined, subject: formData.get("subject") || undefined,
    topic: formData.get("topic") || undefined, reference_url: formData.get("reference_url") || undefined,
  });
  if (!p.success) flash(back, "err", p.error.issues[0].message);

  const rubric = parseRubric(String(formData.get("rubric") ?? ""));
  if (typeof rubric === "string") flash(back, "err", rubric);
  const maxRaw = Number(formData.get("max_marks"));
  const max_marks = rubric.length ? rubric.reduce((n, r) => n + r.max, 0) : Number.isFinite(maxRaw) && maxRaw > 0 && maxRaw <= 1000 ? maxRaw : null;
  const row = {
    ...p.data, rubric, max_marks, allow_late: formData.get("allow_late") === "on",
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
  const back = `/teacher/homework/${hw}`;
  const feedback = z.string().trim().max(3000).parse(String(formData.get("feedback") ?? ""));
  const { data: h } = await supabase.from("homework").select("max_marks, rubric").eq("id", hw).maybeSingle();
  if (!h) flash("/teacher/homework", "err", "Homework not found.");
  const rubric = (h.rubric ?? []) as { criterion: string; max: number }[];
  let marks: number | null = null;
  let rubric_scores: number[] | null = null;
  if (rubric.length) {
    rubric_scores = rubric.map((r, i) => Number(formData.get(`rs_${i}`) || 0));
    if (rubric_scores.some((v, i) => !Number.isFinite(v) || v < 0 || v > rubric[i].max)) flash(back, "err", "A rubric score is above its maximum.");
    marks = rubric_scores.reduce((a, b) => a + b, 0);
  } else if (String(formData.get("marks") ?? "").trim() !== "") {
    marks = Number(formData.get("marks"));
    if (!Number.isFinite(marks) || marks < 0 || (h.max_marks != null && marks > Number(h.max_marks))) flash(back, "err", `Marks must be between 0 and ${h.max_marks ?? "the total"}.`);
  }
  const { error } = await supabase.from("homework_submissions").update({ status: "reviewed", feedback: feedback || null, marks, rubric_scores, reviewed_at: new Date().toISOString() }).eq("id", id).eq("homework_id", hw);
  if (error) flash(back, "err", friendly(error));
  revalidatePath(back);
  flash(back, "ok", "Review saved and the student was notified.");
}
