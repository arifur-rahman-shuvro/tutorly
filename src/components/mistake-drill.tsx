"use client";

import { useMemo, useState } from "react";
import { Check, RotateCcw, X } from "lucide-react";
import { RichText } from "@/components/rich-text";
import { optionLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";

export type DrillQuestion = { id: string; exam: string; body: string; options: { id: string; body: string }[]; correct: string; explanation: string | null; labelStyle: string | undefined };

/** Self-test on past mistakes. Nothing is saved or graded: it is only for learning. */
export function MistakeDrill({ questions }: { questions: DrillQuestion[] }) {
  const [pool, setPool] = useState<DrillQuestion[] | null>(null);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [missed, setMissed] = useState<DrillQuestion[]>([]);
  const [score, setScore] = useState(0);

  const q = pool?.[i];
  const done = pool && i >= pool.length;
  const start = (list: DrillQuestion[]) => { setPool(list); setI(0); setPicked(null); setMissed([]); setScore(0); };
  const order = useMemo(() => questions, [questions]);

  if (!pool) {
    return (
      <div className="card mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Test yourself</h2>
          <p className="text-sm text-muted">Answer these {questions.length} question{questions.length === 1 ? "" : "s"} again, one by one. You see the right answer straight away. Nothing is graded.</p>
        </div>
        <button className="btn btn-primary" onClick={() => start(order)}>Start</button>
      </div>
    );
  }
  if (done) {
    return (
      <div className="card mb-5 text-center" role="status">
        <div className="text-3xl font-semibold tabular-nums">{score} / {pool.length}</div>
        <p className="mt-1 text-sm text-muted">{missed.length === 0 ? "All correct this time. Well done!" : `${missed.length} still to practise.`}</p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {missed.length > 0 && <button className="btn btn-primary" onClick={() => start(missed)}><RotateCcw size={14} aria-hidden /> Retry the {missed.length} I missed</button>}
          <button className="btn" onClick={() => setPool(null)}>Close</button>
        </div>
      </div>
    );
  }
  if (!q) return null;
  const answer = (id: string) => {
    if (picked) return;
    setPicked(id);
    if (id === q.correct) setScore((s) => s + 1); else setMissed((m) => [...m, q]);
  };
  return (
    <div className="card mb-5">
      <div className="mb-2 flex items-center justify-between text-xs text-muted"><span>Question {i + 1} of {pool.length}</span><button className="underline" onClick={() => setPool(null)}>Stop</button></div>
      <div className="mb-1 h-1.5 overflow-hidden rounded-full bg-sunken"><div className="h-full rounded-full bg-brand transition-all" style={{ width: `${(i / pool.length) * 100}%` }} /></div>
      <p className="mt-3 text-lg font-medium"><RichText text={q.body} /></p>
      <ul className="mt-3 space-y-2">
        {q.options.map((o, k) => {
          const right = picked && o.id === q.correct, wrong = picked === o.id && o.id !== q.correct;
          return (
            <li key={o.id}>
              <button type="button" disabled={!!picked} onClick={() => answer(o.id)}
                className={cn("flex min-h-12 w-full items-center gap-3 rounded-xl border px-3 py-2 text-left text-sm transition-colors", right ? "border-good/50 bg-good/10" : wrong ? "border-bad/50 bg-bad/10" : "border-line hover:bg-sunken disabled:opacity-70")}>
                <span className="w-5 shrink-0 font-medium text-muted">{optionLabel(q.labelStyle, k)}</span>
                <span className="min-w-0 flex-1"><RichText text={o.body} /></span>
                {right ? <Check size={16} className="shrink-0 text-good" aria-label="Correct answer" /> : wrong ? <X size={16} className="shrink-0 text-bad" aria-label="Wrong answer" /> : null}
              </button>
            </li>
          );
        })}
      </ul>
      {picked && (
        <div className="mt-3" aria-live="polite">
          <p className="text-sm font-medium">{picked === q.correct ? "Correct!" : "Not quite. The right answer is marked above."}</p>
          {q.explanation ? <div className="mt-2 rounded-2xl border border-brand/20 bg-brand/[0.06] p-3 text-sm"><RichText text={q.explanation} /></div> : null}
          <button className="btn btn-primary mt-3" onClick={() => { setPicked(null); setI((n) => n + 1); }} autoFocus>{i + 1 === pool.length ? "See result" : "Next"}</button>
        </div>
      )}
    </div>
  );
}
