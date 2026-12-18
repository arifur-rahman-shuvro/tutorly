// Export an exam's questions in Learivo's import format ({"format":"learivo-questions","version":1,"questions":[...]}),
// so a student can paste or import them into Learivo and practise them again. Pure functions.

import { romanLabel } from "./labels.ts";

export type ExportQuestion = { body: string; options: string[]; correct: number; explanation: string; statements: string[] };
export type ExportMeta = { subject?: string | null; chapter?: string | null; examName?: string | null; institution?: string | null; examYear?: number | null; tags?: string[] };

const MAX_LEARIVO_OPTIONS = 5;

/** Learivo allows at most 5 options. Keep the correct one and the first wrong ones in their original order. */
export function fitOptions(options: string[], correct: number): { options: string[]; correct: number } {
  if (options.length <= MAX_LEARIVO_OPTIONS) return { options, correct };
  const keep = new Set<number>([correct]);
  for (let i = 0; keep.size < MAX_LEARIVO_OPTIONS && i < options.length; i++) keep.add(i);
  const idx = [...keep].sort((a, b) => a - b);
  return { options: idx.map((i) => options[i]), correct: idx.indexOf(correct) };
}

export function toLearivo(questions: ExportQuestion[], meta: ExportMeta = {}): string {
  const out = questions.map((q) => {
    const fit = fitOptions(q.options, q.correct);
    // Learivo has no separate statements field, so the i, ii, iii lines go into the question text.
    const stem = q.statements.length ? `${q.body}\n${q.statements.map((s, i) => `${romanLabel(i)}. ${s}`).join("\n")}` : q.body;
    const rec: Record<string, unknown> = {
      type: "sba",
      stem,
      options: fit.options.map((text, i) => ({ text, correct: i === fit.correct })),
      explanation: q.explanation ?? "",
    };
    if (meta.subject) rec.subject = meta.subject;
    if (meta.chapter) rec.chapter = meta.chapter;
    rec.tags = meta.tags ?? [];
    if (meta.examName) rec.examName = meta.examName;
    if (meta.institution) rec.institution = meta.institution;
    if (meta.examYear) rec.examYear = meta.examYear;
    return rec;
  });
  return JSON.stringify({ format: "learivo-questions", version: 1, questions: out }, null, 2);
}
