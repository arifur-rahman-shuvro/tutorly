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
// Learivo's format is accepted too (what the AI prompt asks for):
//   { "type": "sba", "stem": "...", "options": [{ "text": "...", "correct": true }, ...],
//     "explanation": "...", "difficulty": 1-5, "subject": "...", "chapter": "...", "tags": ["..."] }
// Only single-answer types (sba, single_choice) can be stored; other types are reported.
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
  /** Only present when the JSON carried it (Learivo format). */
  difficulty?: "easy" | "medium" | "hard";
  subject?: string;
  chapter?: string;
  tags?: string[];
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

    const typeRaw = typeof item.type === "string" ? item.type.trim().toLowerCase().replace(/[\s-]+/g, "_") : "";
    if (typeRaw && typeRaw !== "sba" && typeRaw !== "single_choice" && typeRaw !== "single_best_answer") return fail(`type "${typeRaw}" is not supported. Use single best answer (sba) or single_choice.`);
    const bodyRaw = item.question ?? item.stem ?? item.body ?? item.text ?? item.q;
    const bodyText = typeof bodyRaw === "string" ? bodyRaw.trim() : "";
    if (!bodyText) return fail('missing "question" text.');

    // options: a list, or an object like {"A": "...", "B": "..."}
    let opts: unknown = item.options;
    if (opts && typeof opts === "object" && !Array.isArray(opts)) opts = Object.values(opts as Record<string, unknown>);
    // Learivo style: [{ "text": "...", "correct": true }]
    let flagged: number[] | null = null;
    if (Array.isArray(opts) && opts.length > 0 && opts.every((o) => o && typeof o === "object" && "text" in (o as object))) {
      flagged = (opts as { correct?: unknown }[]).flatMap((o, i) => (o.correct === true ? [i] : []));
      opts = (opts as { text: unknown }[]).map((o) => o.text);
    }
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

    // A Learivo export shows the statements inside the stem too; take them out again so nothing is shown twice.
    let body = bodyText;
    if (statements.length) {
      const tail = "\n" + statements.map((st, i) => `${["i", "ii", "iii", "iv", "v", "vi", "vii", "viii"][i]}. ${st}`).join("\n");
      if (body.endsWith(tail)) body = body.slice(0, -tail.length);
    }

    const ansRaw = item.answer ?? item.correct_answer ?? item.correct;
    if (flagged) {
      if (flagged.length !== 1) return fail(flagged.length === 0 ? "no option is marked correct." : "more than one option is marked correct (only single-answer questions are supported).");
    } else if (typeof ansRaw === "number") return fail('write "answer" as a letter such as "B" or "খ", not a number.');
    let correct = flagged ? flagged[0] : -1;
    let style: LabelStyle | null = null;
    const letter = flagged ? null : letterIndex(ansRaw);
    if (flagged) { /* already known */ }
    else if (letter) { correct = letter.index; style = letter.style; }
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
    const d = Number(item.difficulty);
    const difficulty = Number.isInteger(d) && d >= 1 && d <= 5 ? (d <= 2 ? "easy" : d === 3 ? "medium" : "hard") as "easy" | "medium" | "hard" : undefined;
    const path = Array.isArray(item.path) ? item.path.map((x) => String(x).trim()).filter(Boolean) : [];
    const subject = String(item.subject ?? path[0] ?? "").trim().slice(0, 80) || undefined;
    const chapter = String(item.chapter ?? path[1] ?? "").trim().slice(0, 120) || undefined;
    const tags = Array.isArray(item.tags) ? [...new Set(item.tags.map((t) => String(t).trim().slice(0, 40)).filter(Boolean))].slice(0, 10) : undefined;
    questions.push({ body, marks: marksRaw, options, correct, explanation, statements, labelStyle, difficulty, subject, chapter, tags });
  });
  return { questions, errors };
}
