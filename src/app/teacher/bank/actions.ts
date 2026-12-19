"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { flash, friendly } from "@/lib/flash";
import { parseJsonQuestions } from "@/lib/question-json";
import { loadExamQuestions } from "@/lib/exam-questions";

const UUID = z.string().uuid();
const DIFF = z.enum(["easy", "medium", "hard"]);
const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);
const tagList = (s: string) => [...new Set(s.split(",").map((t) => t.trim().slice(0, 40)).filter(Boolean))].slice(0, 10);

/** Questions in the bank are stored with their answer. Only the teacher can ever read this table. */
export async function importToBank(formData: FormData) {
  const { supabase } = await requireTeacher();
  const path = "/teacher/bank";
  const meta = z.object({ subject: opt(80), chapter: opt(120), difficulty: DIFF })
    .safeParse({ subject: formData.get("subject") || undefined, chapter: formData.get("chapter") || undefined, difficulty: formData.get("difficulty") });
  if (!meta.success) flash(path, "err", "Choose a difficulty.");
  const tags = tagList(String(formData.get("tags") ?? ""));
  const r = parseJsonQuestions(String(formData.get("json") ?? "").slice(0, 400000));
  if (r.errors.length) flash(path, "err", r.errors[0]);
  if (!r.questions.length) flash(path, "err", "No questions found. Paste the JSON from the AI.");
  const rows = r.questions.map((q) => ({
    body: q.body, statements: q.statements, options: q.options, correct: q.correct, marks: q.marks,
    explanation: q.explanation || null, label_style: q.labelStyle, difficulty: q.difficulty ?? meta.data.difficulty,
    // Details inside the JSON (Learivo format) win over the form; the form fills the gaps.
    subject: q.subject ?? meta.data.subject, chapter: q.chapter ?? meta.data.chapter,
    tags: [...new Set([...(q.tags ?? []), ...tags])].slice(0, 10),
  }));
  const { error } = await supabase.from("bank_questions").insert(rows);
  if (error) flash(path, "err", friendly(error));
  revalidatePath(path);
  flash(path, "ok", `${rows.length} question${rows.length === 1 ? "" : "s"} added to the bank.`);
}

export async function updateBankMeta(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const meta = z.object({ subject: opt(80), chapter: opt(120), difficulty: DIFF })
    .safeParse({ subject: formData.get("subject") || undefined, chapter: formData.get("chapter") || undefined, difficulty: formData.get("difficulty") });
  if (!meta.success) flash("/teacher/bank", "err", "Choose a difficulty.");
  const { error } = await supabase.from("bank_questions").update({ ...meta.data, tags: tagList(String(formData.get("tags") ?? "")) }).eq("id", id);
  if (error) flash("/teacher/bank", "err", friendly(error));
  revalidatePath("/teacher/bank");
  flash("/teacher/bank", "ok", "Saved.");
}

export async function deleteBankQuestion(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const { error } = await supabase.from("bank_questions").delete().eq("id", id);
  if (error) flash("/teacher/bank", "err", friendly(error));
  revalidatePath("/teacher/bank");
  flash("/teacher/bank", "ok", "Removed from the bank. Exams that already use it are not affected.");
}

export async function saveExamToBank(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("id"));
  const path = `/teacher/exams/${id}`;
  const difficulty = DIFF.catch("medium").parse(formData.get("difficulty"));
  const data = await loadExamQuestions(supabase, id);
  if (!data || data.questions.length === 0) flash(path, "err", "Save some questions in this exam first.");
  const rows = data!.questions.map((q) => ({
    body: q.body, statements: q.statements, options: q.options, correct: q.correct, marks: q.marks,
    explanation: q.explanation || null, label_style: q.labelStyle, difficulty,
    subject: data!.exam.subject ?? null, chapter: data!.exam.topic ?? null, tags: [] as string[],
  }));
  const { error } = await supabase.from("bank_questions").insert(rows);
  if (error) flash(path, "err", friendly(error));
  revalidatePath("/teacher/bank");
  flash(path, "ok", `${rows.length} question${rows.length === 1 ? "" : "s"} copied to the question bank.`);
}

async function appendToExam(supabase: any, examId: string, bank: any[]) {
  const path = `/teacher/exams/${examId}`;
  const cur = await loadExamQuestions(supabase, examId);
  if (!cur) flash(path, "err", "Exam not found.");
  const existing = cur!.questions.map((q) => ({ body: q.body, marks: q.marks, options: q.options, correct: q.correct, explanation: q.explanation, statements: q.statements, label_style: q.labelStyle }));
  const added = bank.map((b) => ({ body: b.body, marks: Number(b.marks), options: b.options, correct: b.correct, explanation: b.explanation ?? "", statements: b.statements ?? [], label_style: b.label_style }));
  if (existing.length + added.length > 300) flash(path, "err", "An exam can have up to 300 questions.");
  const before = cur!.exam.current_version;
  const { error } = await supabase.rpc("save_exam_questions", { p_exam: examId, p_questions: [...existing, ...added] });
  if (error) flash(path, "err", friendly(error));
  revalidatePath(path);
  const { data: after } = await supabase.from("exams").select("current_version").eq("id", examId).single();
  const forked = after && after.current_version > before;
  flash(path, "ok", `${added.length} question${added.length === 1 ? "" : "s"} added from the bank.${forked ? ` Saved as version ${after.current_version}; existing attempts keep their questions.` : ""}`);
}

export async function addBankToExam(formData: FormData) {
  const { supabase } = await requireTeacher();
  const exam = UUID.parse(formData.get("exam"));
  const ids = formData.getAll("q").map(String).filter((x) => UUID.safeParse(x).success).slice(0, 300);
  if (!ids.length) flash(`/teacher/exams/${exam}/bank`, "err", "Tick at least one question.");
  const { data } = await supabase.from("bank_questions").select("*").in("id", ids);
  await appendToExam(supabase, exam, data ?? []);
}

/** Blueprint: pick N random questions per difficulty (optionally within a subject/chapter), skipping ones already in the exam. */
export async function blueprintToExam(formData: FormData) {
  const { supabase } = await requireTeacher();
  const exam = UUID.parse(formData.get("exam"));
  const path = `/teacher/exams/${exam}/bank`;
  const n = (k: string) => Math.max(0, Math.min(100, Math.floor(Number(formData.get(k)) || 0)));
  const want: Record<string, number> = { easy: n("easy"), medium: n("medium"), hard: n("hard") };
  if (want.easy + want.medium + want.hard === 0) flash(path, "err", "Enter how many questions you want.");
  const subject = String(formData.get("subject") ?? "").trim();
  const chapter = String(formData.get("chapter") ?? "").trim();
  const cur = await loadExamQuestions(supabase, exam);
  const used = new Set((cur?.questions ?? []).map((q) => q.body));
  const picked: any[] = [];
  const short: string[] = [];
  for (const d of ["easy", "medium", "hard"] as const) {
    if (!want[d]) continue;
    let q = supabase.from("bank_questions").select("*").eq("difficulty", d).limit(1000);
    if (subject) q = q.eq("subject", subject);
    if (chapter) q = q.eq("chapter", chapter);
    const { data } = await q;
    const pool = (data ?? []).filter((b: any) => !used.has(b.body));
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const take = pool.slice(0, want[d]);
    if (take.length < want[d]) short.push(`${d}: only ${take.length} of ${want[d]} available`);
    picked.push(...take);
  }
  if (!picked.length) flash(path, "err", "No matching questions in the bank.");
  if (short.length) {
    // Do not silently build a smaller paper than asked for.
    flash(path, "err", `Not enough questions (${short.join(", ")}). Add more to the bank or lower the numbers.`);
  }
  await appendToExam(supabase, exam, picked);
}

/**
 * "The exam needs N questions": picks random questions from the bank (matching the filters, never ones already in the exam)
 * until the exam has N. The picked questions are stored in the exam once, so every student gets the same paper.
 */
export async function fillExamFromBank(formData: FormData) {
  const { supabase } = await requireTeacher();
  const exam = UUID.parse(formData.get("exam"));
  const path = `/teacher/exams/${exam}`;
  const total = Math.floor(Number(formData.get("total")) || 0);
  if (total < 1 || total > 300) flash(path, "err", "Enter how many questions the exam needs (1 to 300).");
  const subject = String(formData.get("subject") ?? "").trim().slice(0, 80);
  const chapter = String(formData.get("chapter") ?? "").trim().slice(0, 120);
  const diff = DIFF.safeParse(formData.get("difficulty"));
  const cur = await loadExamQuestions(supabase, exam);
  if (!cur) flash("/teacher/exams", "err", "Exam not found.");
  const have = cur!.questions.length;
  const need = total - have;
  if (need <= 0) flash(path, "err", `This exam already has ${have} question${have === 1 ? "" : "s"}. Remove some first, or raise the number.`);
  let q = supabase.from("bank_questions").select("*").limit(2000);
  if (subject) q = q.eq("subject", subject);
  if (chapter) q = q.eq("chapter", chapter);
  if (diff.success) q = q.eq("difficulty", diff.data);
  const { data } = await q;
  const used = new Set(cur!.questions.map((x) => x.body));
  const pool = (data ?? []).filter((b: any) => !used.has(b.body));
  if (pool.length < need) flash(path, "err", `The bank has only ${pool.length} matching question${pool.length === 1 ? "" : "s"} but ${need} more ${need === 1 ? "is" : "are"} needed. Add more questions to the bank or lower the number.`);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  await appendToExam(supabase, exam, pool.slice(0, need));
}

const IMAGE_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };

/** Upload a figure for use inside question text. Returns to the bank page with the ready-to-paste markdown. */
export async function uploadQuestionImage(formData: FormData) {
  const { supabase } = await requireTeacher();
  const file = formData.get("image");
  if (!(file instanceof File) || file.size === 0) flash("/teacher/bank", "err", "Choose an image first.");
  if (file.size > 2 * 1024 * 1024) flash("/teacher/bank", "err", "That image is over 2 MB. Make it smaller and try again.");
  const ext = IMAGE_TYPES[file.type];
  if (!ext) flash("/teacher/bank", "err", "Use a PNG, JPG, WebP or GIF image.");
  const path = `${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("question-images").upload(path, file, { contentType: file.type, cacheControl: "31536000" });
  if (error) flash("/teacher/bank", "err", friendly(error));
  const { data } = supabase.storage.from("question-images").getPublicUrl(path);
  redirect(`/teacher/bank?img=${encodeURIComponent(`![figure](${data.publicUrl})`)}`);
}
