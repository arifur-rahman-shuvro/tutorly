"use client";

import { RichText } from "@/components/rich-text";
import { useState } from "react";
import { Check, X, Minus } from "lucide-react";
import { cn, fmtMarks } from "@/lib/utils";
import { fmtDateTime, fmtDuration } from "@/lib/time";
import { optionLabel, romanLabel } from "@/lib/labels";
import { Ring } from "@/components/ui";

type Opt = { id: string; body: string };
type Q = { id: string; body: string; marks: number; selected: string | null; correct: string; options: Opt[]; explanation?: string | null; statements?: string[]; label_style?: string };

/** Renders the JSON from get_attempt_review(). The server already withholds what the viewer may not see. */
export function AnswerSheet({ review }: { review: any }) {
  const a = review.attempt;
  const qs: Q[] = review.questions ?? [];
  const neg = Number(review.exam?.negative_marks ?? 0);

  const [filter, setFilter] = useState<"all" | "wrong" | "skipped" | "correct">("all");
  const status = (q: Q) => (!q.selected ? "skipped" : q.selected === q.correct ? "correct" : "wrong") as "skipped" | "correct" | "wrong";
  const pctScore = a.total_marks ? Math.max(0, Math.round((Number(a.score ?? 0) / Number(a.total_marks)) * 100)) : 0;
  const counts = { all: qs.length, wrong: qs.filter((q) => status(q) === "wrong").length, skipped: qs.filter((q) => status(q) === "skipped").length, correct: qs.filter((q) => status(q) === "correct").length };

  return (
    <div className="space-y-4">
      <div className="glass relative overflow-hidden rounded-3xl p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-brand/20 blur-3xl" aria-hidden />
        <div className="relative flex flex-wrap items-center gap-5">
          {a.score == null ? null : <Ring value={pctScore} label="Score" size={104} />}
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-muted">Score</div>
            <div className="text-3xl font-semibold tabular-nums">{a.score == null ? "—" : fmtMarks(a.score)}<span className="text-base font-normal text-muted"> / {fmtMarks(a.total_marks)}</span></div>
            <div className="mt-1 text-xs text-muted capitalize">{a.mode} · submitted {fmtDateTime(a.submitted_at)}</div>
          </div>
          <div className="grid w-full grid-cols-4 gap-2 sm:w-auto">
            {[["Correct", a.correct, "text-good"], ["Wrong", a.wrong, "text-bad"], ["Skipped", a.skipped, "text-muted"], ["Time", fmtDuration(a.time_taken_s), ""]].map(([l, v, c]) => (
              <div key={l as string} className="rounded-2xl border border-line bg-surface/70 px-3 py-2 text-center">
                <div className={cn("text-lg font-semibold tabular-nums", c as string)}>{v ?? "—"}</div>
                <div className="text-[11px] text-muted">{l}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      {neg > 0 && <p className="text-xs text-muted">Negative marking: each wrong answer loses {fmtMarks(neg)} of that question&apos;s marks.</p>}

      {qs.length > 0 && (
        <div className="tabs" role="tablist" aria-label="Filter questions">
          {(["all", "wrong", "skipped", "correct"] as const).map((f) => (
            <button key={f} type="button" role="tab" aria-selected={filter === f} onClick={() => setFilter(f)} className="tab capitalize">{f} <span className="ml-1.5 text-xs opacity-70">{counts[f]}</span></button>
          ))}
        </div>
      )}

      {qs.length === 0 ? (
        <div className="card text-sm text-muted">{review.level === "score" ? "Your teacher chose to show the score only for this exam." : "The answer review is not available."}</div>
      ) : (
        <ol className="space-y-3">
          {qs.map((q, i) => {
            if (filter !== "all" && status(q) !== filter) return null;
            const skipped = !q.selected;
            const right = q.selected === q.correct;
            return (
              <li key={q.id} className={cn("card border-l-4", skipped ? "border-l-line" : right ? "border-l-good" : "border-l-bad")}>
                <div className="flex items-start justify-between gap-3">
                  <div className="font-medium"><span className="mr-2 text-muted">{i + 1}.</span><RichText text={q.body} /></div>
                  <span className={cn("badge shrink-0", skipped ? "" : right ? "badge-good" : "badge-bad")}>
                    {skipped ? <><Minus size={12} className="mr-1" aria-hidden />Skipped</> : right ? <><Check size={12} className="mr-1" aria-hidden />Correct</> : <><X size={12} className="mr-1" aria-hidden />Wrong</>}
                    <span className="ml-1.5 opacity-70">{fmtMarks(q.marks)}</span>
                  </span>
                </div>
                {q.statements && q.statements.length > 0 && (
                  <ol className="mt-2 space-y-1 text-sm">
                    {q.statements.map((s, k) => <li key={k} className="flex gap-2"><span className="w-6 shrink-0 text-muted">{romanLabel(k)}.</span><span className="min-w-0 flex-1 whitespace-pre-wrap">{s}</span></li>)}
                  </ol>
                )}
                <ul className="mt-3 space-y-1.5">
                  {q.options.map((o, k) => {
                    const isCorrect = o.id === q.correct, isChosen = o.id === q.selected;
                    return (
                      <li key={o.id} className={cn("flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm",
                        isCorrect ? "border-good/40 bg-good/10" : isChosen ? "border-bad/40 bg-bad/10" : "border-line")}>
                        <span className="w-5 shrink-0 font-medium text-muted">{optionLabel(q.label_style, k)}</span>
                        <span className="min-w-0 flex-1"><RichText text={o.body} /></span>
                        {isChosen && <span className="shrink-0 text-xs font-medium">Your pick</span>}
                        {isCorrect && <Check size={16} className="shrink-0 text-good" aria-label="Correct answer" />}
                      </li>
                    );
                  })}
                </ul>
                {q.explanation ? <div className="mt-3 rounded-2xl border border-brand/20 bg-brand/[0.06] p-4 text-sm"><div className="mb-1 text-xs font-semibold uppercase tracking-wider text-brand">Explanation</div><p className="whitespace-pre-wrap leading-relaxed"><RichText text={q.explanation} /></p></div> : null}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
