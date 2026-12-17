"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, ClipboardPaste, Braces } from "lucide-react";
import { parseQuestions } from "@/lib/exam-import";
import { parseJsonQuestions, type RichQuestion } from "@/lib/question-json";
import { optionLabel, romanLabel } from "@/lib/labels";
import { AI_QUESTION_PROMPT } from "@/lib/ai-prompt";
import { CopyButton } from "@/components/client";
import { cn } from "@/lib/utils";

type Q = { key: number; body: string; marks: string; options: string[]; correct: number; explanation: string; statements: string[]; labelStyle: "en" | "bn" };
let counter = 0;
const blank = (): Q => ({ key: ++counter, body: "", marks: "1", options: ["", "", "", ""], correct: 0, explanation: "", statements: [], labelStyle: "en" });

export type EditorQuestion = { body: string; marks: number; options: string[]; correct: number; explanation?: string; statements?: string[]; labelStyle?: "en" | "bn" };

const fromEditor = (q: EditorQuestion): Q => ({
  key: ++counter, body: q.body, marks: String(q.marks), options: q.options, correct: q.correct,
  explanation: q.explanation ?? "", statements: q.statements ?? [], labelStyle: q.labelStyle ?? "en",
});
const fromRich = (q: RichQuestion): Q => fromEditor(q);

const MAX_OPTIONS = 8;

export function QuestionEditor({ initial }: { initial: EditorQuestion[] }) {
  const [qs, setQs] = useState<Q[]>(() => initial.map(fromEditor));
  const [paste, setPaste] = useState("");
  const [json, setJson] = useState("");
  const [panel, setPanel] = useState<null | "paste" | "json">(null);

  const preview = useMemo(() => (paste.trim() ? parseQuestions(paste) : null), [paste]);
  const jsonPreview = useMemo(() => (json.trim() ? parseJsonQuestions(json) : null), [json]);
  const total = qs.reduce((s, q) => s + (Number(q.marks) || 0), 0);

  const update = (i: number, patch: Partial<Q>) => setQs((l) => l.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const move = (i: number, d: number) => setQs((l) => {
    const j = i + d;
    if (j < 0 || j >= l.length) return l;
    const n = [...l];
    [n[i], n[j]] = [n[j], n[i]];
    return n;
  });
  const append = (add: Q[]) => setQs((l) => [...l.filter((q) => q.body.trim() || q.options.some((o) => o.trim())), ...add]);

  // Keep the "correct" index valid after empty options are dropped.
  const payload = JSON.stringify(qs.map((q) => {
    const kept = q.options.map((o, idx) => ({ o: o.trim(), idx })).filter((x) => x.o !== "");
    return {
      body: q.body, marks: Number(q.marks) || 1, options: kept.map((x) => x.o),
      correct: Math.max(0, kept.findIndex((x) => x.idx === q.correct)),
      explanation: q.explanation.trim(), statements: q.statements.map((s) => s.trim()).filter(Boolean), label_style: q.labelStyle,
    };
  }));

  return (
    <div className="space-y-4">
      <input type="hidden" name="questions" value={payload} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">{qs.length} question{qs.length === 1 ? "" : "s"} · {total} total marks</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-sm" onClick={() => setPanel((p) => (p === "json" ? null : "json"))} aria-expanded={panel === "json"}><Braces size={14} /> Import JSON</button>
          <button type="button" className="btn btn-sm" onClick={() => setPanel((p) => (p === "paste" ? null : "paste"))} aria-expanded={panel === "paste"}><ClipboardPaste size={14} /> Paste text</button>
        </div>
      </div>

      {panel === "json" && (
        <div className="card space-y-3 bg-sunken">
          <p className="text-sm text-muted">
            Paste the JSON an AI made from your book or question paper. Each question has <code>question</code>, <code>options</code> (2 to 8), <code>answer</code> (a letter like B or খ), and optionally <code>statements</code>, <code>explanation</code>, <code>marks</code>.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <CopyButton text={AI_QUESTION_PROMPT} label="Copy the AI prompt" />
            <span className="text-xs text-muted">Give this prompt to an AI together with your book / question PDF / photo.</span>
          </div>
          <textarea className="input font-mono text-sm" rows={9} value={json} onChange={(e) => setJson(e.target.value)} aria-label="Questions as JSON"
            placeholder={'{"questions":[{"question":"2 + 2 = ?","options":["3","4","5","6"],"answer":"B","explanation":"2 + 2 = 4","marks":1}]}'} />
          {jsonPreview && (
            <div className="text-sm" aria-live="polite">
              <p className="font-medium">{jsonPreview.questions.length} question{jsonPreview.questions.length === 1 ? "" : "s"} ready{jsonPreview.errors.length ? `, ${jsonPreview.errors.length} problem${jsonPreview.errors.length === 1 ? "" : "s"}` : ""}</p>
              {jsonPreview.errors.length > 0 && <ul className="mt-1 list-disc space-y-0.5 pl-5 text-bad">{jsonPreview.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
            </div>
          )}
          <div className="flex gap-2">
            <button type="button" className="btn btn-primary btn-sm" disabled={!jsonPreview || jsonPreview.questions.length === 0}
              onClick={() => { if (!jsonPreview) return; append(jsonPreview.questions.map(fromRich)); setJson(""); setPanel(null); }}>
              Add {jsonPreview?.questions.length ?? 0} to the exam</button>
            <button type="button" className="btn btn-sm" onClick={() => { setJson(""); setPanel(null); }}>Cancel</button>
          </div>
        </div>
      )}

      {panel === "paste" && (
        <div className="card space-y-3 bg-sunken">
          <p className="text-sm text-muted">Paste questions from a document. Mark the right option with <code>*</code> or add an <code>Answer: B</code> line. Add <code>[2]</code> after a question for 2 marks.</p>
          <textarea className="input font-mono text-sm" rows={9} value={paste} onChange={(e) => setPaste(e.target.value)}
            placeholder={"1. What is 2 + 2?\nA) 3\nB) 4 *\nC) 5\n\n2. Capital of France? [2]\nA. Paris\nB. Rome\nAnswer: A"} aria-label="Pasted questions" />
          {preview && (
            <div className="text-sm" aria-live="polite">
              <p className="font-medium">{preview.questions.length} question{preview.questions.length === 1 ? "" : "s"} ready{preview.errors.length ? `, ${preview.errors.length} problem${preview.errors.length === 1 ? "" : "s"}` : ""}</p>
              {preview.errors.length > 0 && <ul className="mt-1 list-disc space-y-0.5 pl-5 text-bad">{preview.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
            </div>
          )}
          <div className="flex gap-2">
            <button type="button" className="btn btn-primary btn-sm" disabled={!preview || preview.questions.length === 0}
              onClick={() => { if (!preview) return; append(preview.questions.map((q) => fromEditor(q))); setPaste(""); setPanel(null); }}>Add {preview?.questions.length ?? 0} to the exam</button>
            <button type="button" className="btn btn-sm" onClick={() => { setPaste(""); setPanel(null); }}>Cancel</button>
          </div>
        </div>
      )}

      <ol className="space-y-3">
        {qs.map((q, i) => (
          <li key={q.key} className="card space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-serif text-lg font-semibold">Question {i + 1}</span>
              <div className="flex items-center gap-1">
                <label className="mr-2 flex items-center gap-1.5 text-sm text-muted">Marks
                  <input type="number" min="0.25" step="0.25" value={q.marks} onChange={(e) => update(i, { marks: e.target.value })} className="input !min-h-[34px] w-20 px-2 py-1" aria-label={`Marks for question ${i + 1}`} />
                </label>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up"><ArrowUp size={16} /></button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => move(i, 1)} disabled={i === qs.length - 1} aria-label="Move down"><ArrowDown size={16} /></button>
                <button type="button" className="btn btn-ghost btn-sm text-bad" onClick={() => setQs((l) => l.filter((_, j) => j !== i))} aria-label={`Delete question ${i + 1}`}><Trash2 size={16} /></button>
              </div>
            </div>
            <textarea className="input" rows={2} value={q.body} onChange={(e) => update(i, { body: e.target.value })} placeholder="Question text" aria-label={`Question ${i + 1} text`} />

            {q.statements.length > 0 && (
              <div className="space-y-2">
                <div className="text-sm font-medium text-muted">Statements</div>
                {q.statements.map((s, k) => (
                  <div key={k} className="flex items-center gap-2">
                    <span className="w-6 shrink-0 text-sm font-medium text-muted">{romanLabel(k)}.</span>
                    <input className="input" value={s} placeholder={`Statement ${romanLabel(k)}`} aria-label={`Statement ${romanLabel(k)} of question ${i + 1}`}
                      onChange={(e) => update(i, { statements: q.statements.map((x, j) => (j === k ? e.target.value : x)) })} />
                    <button type="button" className="btn btn-ghost btn-sm" aria-label="Remove statement" onClick={() => update(i, { statements: q.statements.filter((_, j) => j !== k) })}><Trash2 size={14} /></button>
                  </div>
                ))}
              </div>
            )}
            {q.statements.length < 8 && (
              <button type="button" className="btn btn-sm" onClick={() => update(i, { statements: [...q.statements, ""] })}><Plus size={14} /> {q.statements.length ? "Add statement" : "Add statements (i, ii, iii)"}</button>
            )}

            <fieldset className="space-y-2">
              <legend className="sr-only">Options for question {i + 1}</legend>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-muted">Options ({q.options.length})</span>
                <label className="flex items-center gap-1.5 text-sm text-muted">Labels
                  <select className="input !min-h-[34px] w-auto px-2 py-1" value={q.labelStyle} onChange={(e) => update(i, { labelStyle: e.target.value as "en" | "bn" })} aria-label={`Option labels for question ${i + 1}`}>
                    <option value="en">A B C D</option><option value="bn">ক খ গ ঘ</option>
                  </select>
                </label>
              </div>
              {q.options.map((o, k) => (
                <div key={k} className="flex items-center gap-2">
                  <input type="radio" name={`correct-${q.key}`} checked={q.correct === k} onChange={() => update(i, { correct: k })} className="h-4 w-4 shrink-0 accent-[rgb(var(--good))]" aria-label={`Option ${optionLabel(q.labelStyle, k)} is correct`} />
                  <span className="w-5 shrink-0 text-sm font-medium text-muted">{optionLabel(q.labelStyle, k)}</span>
                  <input className={cn("input", q.correct === k && "border-good")} value={o} placeholder={`Option ${optionLabel(q.labelStyle, k)}`}
                    onChange={(e) => update(i, { options: q.options.map((x, j) => (j === k ? e.target.value : x)) })} aria-label={`Option ${optionLabel(q.labelStyle, k)} of question ${i + 1}`} />
                  {q.options.length > 2 && (
                    <button type="button" className="btn btn-ghost btn-sm" aria-label="Remove option"
                      onClick={() => update(i, { options: q.options.filter((_, j) => j !== k), correct: q.correct === k ? 0 : q.correct > k ? q.correct - 1 : q.correct })}><Trash2 size={14} /></button>
                  )}
                </div>
              ))}
              {q.options.length < MAX_OPTIONS && <button type="button" className="btn btn-sm" onClick={() => update(i, { options: [...q.options, ""] })}><Plus size={14} /> Add option</button>}
              <p className="hint">Select the circle next to the correct answer.</p>
            </fieldset>

            <label className="block space-y-1 text-sm">
              <span className="font-medium text-muted">Explanation (shown to students after the answers open)</span>
              <textarea className="input" rows={2} value={q.explanation} onChange={(e) => update(i, { explanation: e.target.value })} aria-label={`Explanation for question ${i + 1}`} />
            </label>
          </li>
        ))}
      </ol>

      <button type="button" className="btn" onClick={() => setQs((l) => [...l, blank()])}><Plus size={16} /> Add question</button>
    </div>
  );
}
