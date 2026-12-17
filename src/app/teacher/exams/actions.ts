"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { flash, friendly } from "@/lib/flash";
import { syncAssignments } from "@/lib/assign";
import { fromLocalInput } from "@/lib/time";

const UUID = z.string().uuid();
const optText = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);

const examSchema = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(160),
  kind: z.enum(["quiz", "exam"]),
  mode: z.enum(["group", "individual"]),
  subject: optText(80),
  topic: optText(120),
  instructions: optText(3000),
  duration_minutes: z.coerce.number().int().min(1).max(600).nullable(),
  attempt_limit: z.coerce.number().int().min(1).max(20),
  count_policy: z.enum(["first", "best"]),
  negative_marks: z.coerce.number().min(0).max(1),
  result_visibility: z.enum(["hidden", "score", "full"]),
});

export async function saveExam(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = String(formData.get("id") || "");
  const back = id ? `/teacher/exams/${id}` : "/teacher/exams/new";

  const durationRaw = String(formData.get("duration_minutes") ?? "").trim();
  const p = examSchema.safeParse({
    title: formData.get("title"), kind: formData.get("kind"), mode: formData.get("mode"),
    subject: formData.get("subject") || undefined, topic: formData.get("topic") || undefined, instructions: formData.get("instructions") || undefined,
    duration_minutes: durationRaw === "" ? null : durationRaw,
    attempt_limit: formData.get("attempt_limit") || 1, count_policy: formData.get("count_policy"),
    negative_marks: formData.get("negative_marks") || 0, result_visibility: formData.get("result_visibility"),
  });
  if (!p.success) flash(back, "err", "Please check the exam settings: " + p.error.issues[0].message);

  const window_start = fromLocalInput(formData.get("window_start"));
  const window_end = fromLocalInput(formData.get("window_end"));
  if ((window_start && !window_end) || (!window_start && window_end)) {
    if (p.data.mode === "group" || window_start) flash(back, "err", "Set both a start and an end, or leave both empty.");
  }
  if (window_start && window_end && new Date(window_end) <= new Date(window_start)) flash(back, "err", "The end must be after the start.");

  const row = {
    ...p.data, window_start, window_end,
    results_after_close: formData.get("results_after_close") === "on",
    leaderboard_visible: formData.get("leaderboard_visible") === "on",
    shuffle: formData.get("shuffle") === "on",
  };

  let examId = id;
  if (id) {
    const { error } = await supabase.from("exams").update(row).eq("id", id);
    if (error) flash(back, "err", friendly(error));
  } else {
    const { data, error } = await supabase.from("exams").insert(row).select("id").single();
    if (error) flash(back, "err", friendly(error));
    examId = data!.id;
    await supabase.from("exam_versions").insert({ exam_id: examId, version_no: 1 });
  }
  const sync = await syncAssignments(supabase, "exam_id", examId, formData.getAll("targets"));
  if (sync.error) flash(`/teacher/exams/${examId}`, "err", sync.error);
  revalidatePath("/teacher/exams");
  flash(`/teacher/exams/${examId}`, "ok", id ? "Settings saved." : "Exam created. Now add the questions.");
}

const qSchema = z.array(z.object({
  body: z.string().trim().min(1, "Every question needs text."),
  marks: z.coerce.number().positive("Marks must be positive.").max(1000),
  options: z.array(z.string().trim().min(1, "Options cannot be empty.")).min(2, "Each question needs at least 2 options.").max(8, "At most 8 options per question."),
  correct: z.coerce.number().int().min(0),
  explanation: z.string().trim().max(3000).optional().default(""),
  statements: z.array(z.string().trim().min(1, "Statements cannot be empty.")).max(8).optional().default([]),
  label_style: z.enum(["en", "bn"]).optional().default("en"),
})).max(300);

export async function saveQuestions(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const path = `/teacher/exams/${id}`;
  let raw: unknown;
  try { raw = JSON.parse(String(formData.get("questions") ?? "[]")); } catch { flash(path, "err", "Could not read the questions."); }
  const p = qSchema.safeParse(raw);
  if (!p.success) flash(path, "err", p.error.issues[0].message);
  for (const [i, q] of p.data.entries()) if (q.correct >= q.options.length) flash(path, "err", `Question ${i + 1}: pick the correct option.`);

  const before = await supabase.from("exams").select("current_version").eq("id", id).single();
  const { error } = await supabase.rpc("save_exam_questions", { p_exam: id, p_questions: p.data });
  if (error) flash(path, "err", friendly(error));
  const after = await supabase.from("exams").select("current_version").eq("id", id).single();
  revalidatePath(path);
  const forked = after.data && before.data && after.data.current_version > before.data.current_version;
  flash(path, "ok", forked
    ? `Saved as version ${after.data!.current_version}. Existing attempts and results keep the questions they were given.`
    : `${p.data.length} question${p.data.length === 1 ? "" : "s"} saved.`);
}

export async function setExamStatus(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const to = z.enum(["draft", "published", "archived"]).parse(formData.get("to"));
  const path = `/teacher/exams/${id}`;

  if (to === "published") {
    const { data: e } = await supabase.from("exams").select("mode, window_start, window_end, duration_minutes, current_version").eq("id", id).single();
    if (!e) flash("/teacher/exams", "err", "Exam not found.");
    if (e.mode === "group" && (!e.window_start || !e.window_end || !e.duration_minutes)) flash(path, "err", "A group exam needs a start, an end and a duration before publishing.");
    const { data: v } = await supabase.from("exam_versions").select("id").eq("exam_id", id).eq("version_no", e.current_version).maybeSingle();
    const { count: nq } = v ? await supabase.from("questions").select("id", { count: "exact", head: true }).eq("version_id", v.id) : { count: 0 };
    if (!nq) flash(path, "err", "Add at least one question before publishing.");
    const { count: nt } = await supabase.from("assignments").select("id", { count: "exact", head: true }).eq("exam_id", id);
    if (!nt) flash(path, "err", "Choose who this exam is for before publishing.");
  }
  const { error } = await supabase.from("exams").update({ status: to }).eq("id", id);
  if (error) flash(path, "err", friendly(error));
  revalidatePath("/teacher/exams");
  flash(path, "ok", to === "published" ? "Published. Assigned students were notified." : to === "archived" ? "Archived. Results are kept." : "Moved back to draft.");
}

export async function duplicateExam(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const { data, error } = await supabase.rpc("duplicate_exam", { p_exam: id });
  if (error) flash(`/teacher/exams/${id}`, "err", friendly(error));
  revalidatePath("/teacher/exams");
  redirect(`/teacher/exams/${data}?ok=${encodeURIComponent("Copied as a draft. Set the schedule and assign it.")}`);
}

export async function deleteExam(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const { count } = await supabase.from("attempts").select("id", { count: "exact", head: true }).eq("exam_id", id);
  if ((count ?? 0) > 0) flash(`/teacher/exams/${id}`, "err", "This exam has student attempts. Archive it instead so results are kept.");
  const { error } = await supabase.from("exams").delete().eq("id", id);
  if (error) flash(`/teacher/exams/${id}`, "err", friendly(error));
  revalidatePath("/teacher/exams");
  redirect("/teacher/exams?ok=" + encodeURIComponent("Exam deleted."));
}

export async function saveOverride(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const path = `/teacher/exams/${id}/results`;
  const student = UUID.safeParse(formData.get("student"));
  if (!student.success) flash(path, "err", "Choose a student.");
  const extra = z.coerce.number().int().min(0).max(10).parse(formData.get("extra") || 0);
  const window_end = fromLocalInput(formData.get("window_end"));
  const { error } = await supabase.from("exam_overrides").upsert({ exam_id: id, student_id: student.data, extra_attempts: extra, window_end });
  if (error) flash(path, "err", friendly(error));
  revalidatePath(path);
  flash(path, "ok", "Exception saved for that student.");
}

export async function removeOverride(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const student = UUID.parse(formData.get("student"));
  await supabase.from("exam_overrides").delete().match({ exam_id: id, student_id: student });
  revalidatePath(`/teacher/exams/${id}/results`);
  flash(`/teacher/exams/${id}/results`, "ok", "Exception removed.");
}
