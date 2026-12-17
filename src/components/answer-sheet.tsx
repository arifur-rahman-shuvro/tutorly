import { Check, X, Minus } from "lucide-react";
import { cn, fmtMarks } from "@/lib/utils";
import { fmtDateTime, fmtDuration } from "@/lib/time";
import { optionLabel, romanLabel } from "@/lib/labels";

type Opt = { id: string; body: string };
type Q = { id: string; body: string; marks: number; selected: string | null; correct: string; options: Opt[]; explanation?: string | null; statements?: string[]; label_style?: string };

/** Renders the JSON from get_attempt_review(). The server already withholds what the viewer may not see. */
export function AnswerSheet({ review }: { review: any }) {
  const a = review.attempt;
  const qs: Q[] = review.questions ?? [];
  const neg = Number(review.exam?.negative_marks ?? 0);

  return (
    <div className="space-y-4">
      <div className="card grid gap-4 sm:grid-cols-4">
        <div><div className="text-xs font-medium uppercase tracking-wide text-muted">Score</div><div className="font-serif text-3xl font-semibold">{a.score == null ? "—" : fmtMarks(a.score)}<span className="text-base font-normal text-muted"> / {fmtMarks(a.total_marks)}</span></div></div>
        <div><div className="text-xs font-medium uppercase tracking-wide text-muted">Correct / wrong / skipped</div><div className="mt-1 text-lg font-semibold">{a.correct ?? "—"} / {a.wrong ?? "—"} / {a.skipped ?? "—"}</div></div>
        <div><div className="text-xs font-medium uppercase tracking-wide text-muted">Time taken</div><div className="mt-1 text-lg font-semibold">{fmtDuration(a.time_taken_s)}</div></div>
        <div><div className="text-xs font-medium uppercase tracking-wide text-muted">Submitted</div><div className="mt-1 text-sm font-medium">{fmtDateTime(a.submitted_at)}</div><div className="text-xs text-muted capitalize">{a.mode}</div></div>
      </div>
      {neg > 0 && <p className="text-xs text-muted">Negative marking: each wrong answer loses {fmtMarks(neg)} of that question&apos;s marks.</p>}

      {qs.length === 0 ? (
        <div className="card text-sm text-muted">{review.level === "score" ? "Your teacher chose to show the score only for this exam." : "The answer review is not available."}</div>
      ) : (
        <ol className="space-y-3">
          {qs.map((q, i) => {
            const skipped = !q.selected;
            const right = q.selected === q.correct;
            return (
              <li key={q.id} className="card">
                <div className="flex items-start justify-between gap-3">
                  <div className="font-medium"><span className="mr-2 text-muted">{i + 1}.</span><span className="whitespace-pre-wrap">{q.body}</span></div>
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
                      <li key={o.id} className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-sm",
                        isCorrect ? "border-good/40 bg-good/10" : isChosen ? "border-bad/40 bg-bad/10" : "border-line")}>
                        <span className="w-5 shrink-0 font-medium text-muted">{optionLabel(q.label_style, k)}</span>
                        <span className="min-w-0 flex-1">{o.body}</span>
                        {isChosen && <span className="shrink-0 text-xs font-medium">Your pick</span>}
                        {isCorrect && <Check size={16} className="shrink-0 text-good" aria-label="Correct answer" />}
                      </li>
                    );
                  })}
                </ul>
                {q.explanation ? <div className="mt-3 rounded-lg bg-sunken p-3 text-sm"><div className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-muted">Explanation</div><p className="whitespace-pre-wrap leading-relaxed">{q.explanation}</p></div> : null}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
