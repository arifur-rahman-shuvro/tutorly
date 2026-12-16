// Paste-to-import MCQs. Format (blank lines optional):
//
//   1. What is 2 + 2? [2]          <- optional [marks] at the end of the question line
//   A) 3
//   B) 4 *                         <- mark the correct option with a trailing (or leading) *
//   C) 5
//
//   2. Capital of France?
//   A. Paris
//   B. Rome
//   Answer: A                      <- or give the answer on its own line

export type ImportedQuestion = { body: string; marks: number; options: string[]; correct: number };
export type ImportResult = { questions: ImportedQuestion[]; errors: string[] };

const Q_START = /^\s*(?:q(?:uestion)?\s*)?(\d+)\s*[.):]\s*(.+)$/i;
const Q_START_BARE = /^\s*q(?:uestion)?\s*[:.)]\s*(.+)$/i;
const OPTION = /^\s*(\*)?\s*\(?([A-Fa-f])[.)]\s+(.+?)\s*(\*)?\s*$/;
const ANSWER = /^\s*(?:ans(?:wer)?|correct)\s*[:=-]\s*\(?([A-Fa-f])\)?\s*$/i;
const MARKS = /\s*\[(\d+(?:\.\d+)?)\]\s*$/;

type Draft = { body: string; marks: number; options: string[]; correct: number[]; answerLetter?: number };

export function parseQuestions(text: string): ImportResult {
  const errors: string[] = [];
  const drafts: Draft[] = [];
  let cur: Draft | null = null;

  const start = (raw: string) => {
    let body = raw.trim();
    let marks = 1;
    const m = body.match(MARKS);
    if (m) {
      marks = Number(m[1]);
      body = body.replace(MARKS, "").trim();
    }
    cur = { body, marks, options: [], correct: [] };
    drafts.push(cur);
  };

  for (const line of text.replace(/\r/g, "").split("\n")) {
    if (!line.trim()) continue;
    const qs = line.match(Q_START) ?? null;
    const qb = qs ? null : line.match(Q_START_BARE);
    const op = line.match(OPTION);
    const an = line.match(ANSWER);

    if (an && cur) {
      (cur as Draft).answerLetter = an[1].toUpperCase().charCodeAt(0) - 65;
    } else if (op && cur) {
      const d = cur as Draft;
      if (op[1] || op[4]) d.correct.push(d.options.length);
      d.options.push(op[3].trim());
    } else if (qs) {
      start(qs[2]);
    } else if (qb) {
      start(qb[1]);
    } else if (cur) {
      const d = cur as Draft;
      if (d.options.length === 0) d.body += "\n" + line.trim();
      else d.options[d.options.length - 1] += " " + line.trim();
    } else {
      errors.push(`Ignored text before the first question: "${line.trim().slice(0, 40)}"`);
    }
  }

  const questions: ImportedQuestion[] = [];
  drafts.forEach((d, i) => {
    const n = i + 1;
    const correct = d.answerLetter != null ? [d.answerLetter] : d.correct;
    if (!d.body) return errors.push(`Question ${n}: no question text.`);
    if (d.options.length < 2) return errors.push(`Question ${n}: needs at least 2 options.`);
    if (d.options.length > 6) return errors.push(`Question ${n}: at most 6 options.`);
    if (correct.length === 0) return errors.push(`Question ${n}: mark the correct option with * or add "Answer: B".`);
    if (correct.length > 1) return errors.push(`Question ${n}: more than one correct option marked.`);
    if (correct[0] < 0 || correct[0] >= d.options.length) return errors.push(`Question ${n}: the answer letter does not match an option.`);
    if (!(d.marks > 0)) return errors.push(`Question ${n}: marks must be positive.`);
    questions.push({ body: d.body, marks: d.marks, options: d.options, correct: correct[0] });
  });
  return { questions, errors };
}
