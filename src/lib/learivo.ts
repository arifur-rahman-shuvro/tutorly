// Export an exam's questions in Learivo's import format ({"format":"learivo-questions","version":1,"questions":[...]}).
// The questions are exported exactly as they are in the exam: text, option order, correct answer and
// explanation are copied unchanged. Nothing is added, removed, trimmed or reworded.
// Two things follow from Learivo's own format:
//  - Learivo has no "statements" field, so for a multi-statement question the statements are shown under the
//    question in the "stem" (the original lines, labelled i., ii., iii. as in Tutorly). The untouched list is also kept in "statements".
//  - Learivo accepts at most 5 options. Questions with more are exported unchanged and listed by learivoWarnings().

import { romanLabel } from "./labels.ts";

export type ExportQuestion = { body: string; options: string[]; correct: number; explanation: string; statements: string[]; marks?: number; labelStyle?: string };

export const LEARIVO_MAX_OPTIONS = 5;

/** 1-based numbers of questions Learivo cannot import as they are (more than 5 options). */
export function learivoWarnings(questions: ExportQuestion[]): number[] {
  return questions.flatMap((q, i) => (q.options.length > LEARIVO_MAX_OPTIONS ? [i + 1] : []));
}

export function toLearivo(questions: ExportQuestion[]): string {
  const out = questions.map((q) => {
    const stem = q.statements.length ? `${q.body}\n${q.statements.map((s, i) => `${romanLabel(i)}. ${s}`).join("\n")}` : q.body;
    const rec: Record<string, unknown> = {
      type: "sba",
      stem,
      options: q.options.map((text, i) => ({ text, correct: i === q.correct })),
      explanation: q.explanation,
    };
    if (q.statements.length) rec.statements = q.statements;
    if (q.marks !== undefined) rec.marks = q.marks;
    return rec;
  });
  return JSON.stringify({ format: "learivo-questions", version: 1, questions: out }, null, 2);
}
