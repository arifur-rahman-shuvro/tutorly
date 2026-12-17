// Import questions from JSON (typically produced by an AI from a book or a question paper).
//
// {
//   "questions": [
//     { "question": "...", "statements": ["...", "..."],       <- optional: i, ii, iii lines (বহুপদী)
//       "options": ["...", "...", "...", "..."],               <- 2 to 8 options
//       "answer": "B",                                        <- A-H or ক খ গ ঘ ঙ চ ছ জ
//       "label_style": "en" | "bn",                           <- optional, guessed from the answer letter
//       "marks": 1, "explanation": "..." }
//   ]
// }
// Exactly one option is correct per question. Pure functions only, so they can be unit tested without the app.

import { BN_LETTERS, EN_LETTERS, type LabelStyle } from "./labels.ts";

export type RichQuestion = {
  body: string;
  marks: number;
  options: string[];
  correct: number;
  explanation: string;
  statements: string[];
  labelStyle: LabelStyle;
};
export type JsonImportResult = { questions: RichQuestion[]; errors: string[] };

const MAX_QUESTIONS = 300;
const OPTION_LABEL = /^\s*\(?([A-Ha-h]|[কখগঘঙচছজ])\)?\s*[.)।:]\s*/;
const STATEMENT_LABEL = /^\s*\(?(?:viii|vii|vi|iv|ix|v|iii|ii|i|[১-৮])\)?\s*[.)।]\s*/i;

function extractJson(text: string): string {
  let t = text.trim();
  t = t.replace(/^```[a-zA-Z]*\s*\n?/, "").replace(/\n?```\s*$/, "").trim();
  const firstObj = t.indexOf("{"), firstArr = t.indexOf("[");
  const starts = [firstObj, firstArr].filter((n) => n >= 0);
  if (!starts.length) return t;
  const start = Math.min(...starts);
  const end = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
  return end > start ? t.slice(start, end + 1) : t.slice(start);
}

function letterIndex(raw: unknown): { index: number; style: LabelStyle } | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim().replace(/^[(\[]|[)\].।:]$/g, "").trim();
  if (s.length === 0) return null;
  const en = EN_LETTERS.indexOf(s.toUpperCase());
  if (en >= 0 && s.length === 1) return { index: en, style: "en" };
  const bn = BN_LETTERS.indexOf(s);
  if (bn >= 0) return { index: bn, style: "bn" };
  return null;
}

export function parseJsonQuestions(text: string): JsonImportResult {
  const questions: RichQuestion[] = [];
  const errors: string[] = [];
  if (!text.trim()) return { questions, errors };

  let data: unknown;
  try {
    data = JSON.parse(extractJson(text));
  } catch (e) {
    return { questions, errors: [`That is not valid JSON (${(e as Error).message}). Paste exactly what the AI gave you, from { to }.`] };
  }
  const list: unknown = Array.isArray(data) ? data : (data as { questions?: unknown } | null)?.questions;
  if (!Array.isArray(list)) return { questions, errors: ['Expected {"questions": [ ... ]} or a list of questions.'] };
  if (list.length > MAX_QUESTIONS) errors.push(`Only the first ${MAX_QUESTIONS} questions are used.`);

  list.slice(0, MAX_QUESTIONS).forEach((raw, idx) => {
    const n = idx + 1;
    const fail = (msg: string) => errors.push(`Question ${n}: ${msg}`);
    if (!raw || typeof raw !== "object") return fail("not an object.");
    const item = raw as Record<string, unknown>;

    const bodyRaw = item.question ?? item.body ?? item.text ?? item.q;
    const body = typeof bodyRaw === "string" ? bodyRaw.trim() : "";
    if (!body) return fail('missing "question" text.');

    // options: a list, or an object like {"A": "...", "B": "..."}
    let opts: unknown = item.options;
    if (opts && typeof opts === "object" && !Array.isArray(opts)) opts = Object.values(opts as Record<string, unknown>);
    if (!Array.isArray(opts) || opts.some((o) => typeof o !== "string" && typeof o !== "number")) return fail('"options" must be a list of texts.');
    let options = (opts as (string | number)[]).map((o) => String(o).trim());
    if (options.length < 2 || options.length > 8) return fail(`needs 2 to 8 options (found ${options.length}).`);
    if (options.some((o) => !o)) return fail("has an empty option.");

    // Remove "A) " / "ক. " prefixes, but only when every option carries one.
    let labelStyleFromOptions: LabelStyle | null = null;
    if (options.every((o) => OPTION_LABEL.test(o))) {
      const first = options[0].match(OPTION_LABEL)![1];
      labelStyleFromOptions = BN_LETTERS.includes(first) ? "bn" : "en";
      options = options.map((o) => o.replace(OPTION_LABEL, "").trim());
      if (options.some((o) => !o)) return fail("has an empty option.");
    }

    let statements: string[] = [];
    if (item.statements !== undefined && item.statements !== null) {
      if (!Array.isArray(item.statements) || item.statements.some((s) => typeof s !== "string")) return fail('"statements" must be a list of texts.');
      statements = (item.statements as string[]).map((s) => s.replace(STATEMENT_LABEL, "").trim());
      if (statements.length > 8) return fail("has more than 8 statements.");
      if (statements.some((s) => !s)) return fail("has an empty statement.");
    }

    const ansRaw = item.answer ?? item.correct_answer ?? item.correct;
    if (typeof ansRaw === "number") return fail('write "answer" as a letter such as "B" or "খ", not a number.');
    let correct = -1;
    let style: LabelStyle | null = null;
    const letter = letterIndex(ansRaw);
    if (letter) { correct = letter.index; style = letter.style; }
    else if (typeof ansRaw === "string" && ansRaw.trim()) {
      const hit = options.findIndex((o) => o === ansRaw.trim());
      if (hit >= 0) correct = hit;
    }
    if (correct < 0) return fail('missing or unreadable "answer" (use the letter of the correct option).');
    if (correct >= options.length) return fail(`answer ${String(ansRaw)} is outside the ${options.length} options.`);

    const styleRaw = item.label_style;
    let labelStyle: LabelStyle = style ?? labelStyleFromOptions ?? "en";
    if (styleRaw === "en" || styleRaw === "bn") labelStyle = styleRaw;

    const marksRaw = item.marks === undefined || item.marks === null || item.marks === "" ? 1 : Number(item.marks);
    if (!Number.isFinite(marksRaw) || marksRaw <= 0 || marksRaw > 1000) return fail('"marks" must be a positive number.');

    const explanation = typeof item.explanation === "string" ? item.explanation.trim() : "";
    questions.push({ body, marks: marksRaw, options, correct, explanation, statements, labelStyle });
  });
  return { questions, errors };
}
