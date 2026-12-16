"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, ClipboardPaste } from "lucide-react";
import { parseQuestions } from "@/lib/exam-import";
import { cn } from "@/lib/utils";

type Q = { key: number; body: string; marks: string; options: string[]; correct: number };
let counter = 0;
const blank = (): Q => ({ key: ++counter, body: "", marks: "1", options: ["", "", "", ""], correct: 0 });

export type EditorQuestion = { body: string; marks: number; options: string[]; correct: number };

export function QuestionEditor({ initial }: { initial: EditorQuestion[] }) {
  const [qs, setQs] = useState<Q[]>(() => initial.map((q) => ({ key: ++counter, body: q.body, marks: String(q.marks), options: q.options, correct: q.correct })));
  const [paste, setPaste] = useState("");
  const [showPaste, setShowPaste] = useState(false);

  const preview = useMemo(() => (paste.trim() ? parseQuestions(paste) : null), [paste]);
  const total = qs.reduce((s, q) => s + (Number(q.marks) || 0), 0);

  const update = (i: number, patch: Partial<Q>) => setQs((l) => l.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const move = (i: number, d: number) => setQs((l) => {
    const j = i + d;
    if (j < 0 || j >= l.length) return l;
    const n = [...l];
    [n[i], n[j]] = [n[j], n[i]];
    return n;
  });

  // Keep the "correct" index valid after empty options are dropped.
  const payload = JSON.stringify(qs.map((q) => {
    const kept = q.options.map((o, idx) => ({ o: o.trim(), idx })).filter((x) => x.o !== "");
    return { body: q.body, marks: Number(q.marks) || 1, options: kept.map((x) => x.o), correct: Math.max(0, kept.findIndex((x) => x.idx === q.correct)) };
  }));

  return (
    <div className="space-y-4">
      <input type="hidden" name="questions" value={payload} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">{qs.length} question{qs.length === 1 ? "" : "s"} · {total} total marks</p>
        <button type="button" className="btn btn-sm" onClick={() => setShowPaste((v) => !v)} aria-expanded={showPaste}><ClipboardPaste size={14} /> Paste questions</button>
      </div>

      {showPaste && (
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
              onClick={() => {
                if (!preview) return;
                setQs((l) => [...l.filter((q) => q.body.trim() || q.options.some((o) => o.trim())), ...preview.questions.map((q) => ({ key: ++counter, body: q.body, marks: String(q.marks), options: q.options, correct: q.correct }))]);
                setPaste("");
                setShowPaste(false);
              }}>Add {preview?.questions.length ?? 0} to the exam</button>
            <button type="button" className="btn btn-sm" onClick={() => { setPaste(""); setShowPaste(false); }}>Cancel</button>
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
            <fieldset className="space-y-2">
              <legend className="sr-only">Options for question {i + 1}</legend>
              {q.options.map((o, k) => (
                <div key={k} className="flex items-center gap-2">
                  <input type="radio" name={`correct-${q.key}`} checked={q.correct === k} onChange={() => update(i, { correct: k })} className="h-4 w-4 shrink-0 accent-[rgb(var(--good))]" aria-label={`Option ${String.fromCharCode(65 + k)} is correct`} />
                  <span className="w-5 shrink-0 text-sm font-medium text-muted">{String.fromCharCode(65 + k)}</span>
                  <input className={cn("input", q.correct === k && "border-good")} value={o} placeholder={`Option ${String.fromCharCode(65 + k)}`}
                    onChange={(e) => update(i, { options: q.options.map((x, j) => (j === k ? e.target.value : x)) })} aria-label={`Option ${String.fromCharCode(65 + k)} of question ${i + 1}`} />
                  {q.options.length > 2 && (
                    <button type="button" className="btn btn-ghost btn-sm" aria-label="Remove option"
                      onClick={() => update(i, { options: q.options.filter((_, j) => j !== k), correct: q.correct === k ? 0 : q.correct > k ? q.correct - 1 : q.correct })}><Trash2 size={14} /></button>
                  )}
                </div>
              ))}
              {q.options.length < 6 && <button type="button" className="btn btn-sm" onClick={() => update(i, { options: [...q.options, ""] })}><Plus size={14} /> Add option</button>}
              <p className="hint">Select the circle next to the correct answer.</p>
            </fieldset>
          </li>
        ))}
      </ol>

      <button type="button" className="btn" onClick={() => setQs((l) => [...l, blank()])}><Plus size={16} /> Add question</button>
    </div>
  );
}
