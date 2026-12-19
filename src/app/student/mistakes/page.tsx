import Link from "next/link";
import { RichText } from "@/components/rich-text";
import { Check, X } from "lucide-react";
import { requireStudent, type Row } from "@/lib/auth";
import { Empty, PageHeader } from "@/components/ui";
import { optionLabel } from "@/lib/labels";
import { MistakeDrill, type DrillQuestion } from "@/components/mistake-drill";
import { cn } from "@/lib/utils";

export const metadata = { title: "Mistake Notebook" };
export const dynamic = "force-dynamic";

const MAX_ATTEMPTS = 8;

/** Every question the student got wrong or skipped in recent exams, with the right answer and explanation. Uses only what the exam's result rules already let the student see. */
export default async function Mistakes() {
  const { supabase } = await requireStudent();
  const { data: mine } = await supabase.rpc("my_attempts");
  const recent = ((mine ?? []) as Row[])
    .filter((a) => a.status === "submitted" && a.mode !== "practice" && a.level === "full")
    .slice(0, MAX_ATTEMPTS);
  const reviews = await Promise.all(recent.map((a) => supabase.rpc("get_attempt_review", { p_attempt: a.id }).then((r) => ({ a, review: r.data }))));

  const seen = new Set<string>();
  const items: { exam: string; examId: string; attemptId: string; q: any }[] = [];
  for (const { a, review } of reviews) {
    for (const q of review?.questions ?? []) {
      if (q.selected && q.selected === q.correct) continue;
      if (seen.has(q.body)) continue;
      seen.add(q.body);
      items.push({ exam: a.exam_title, examId: a.exam_id, attemptId: a.id, q });
    }
  }

  const drill: DrillQuestion[] = items.filter(({ q }) => q.options?.length >= 2 && q.correct).map(({ exam, q }) => ({
    id: q.id, exam, body: q.body, options: q.options.map((o: any) => ({ id: o.id, body: o.body })), correct: q.correct, explanation: q.explanation ?? null, labelStyle: q.label_style,
  }));

  return (
    <>
      <PageHeader title="Mistake Notebook" subtitle={`Questions you got wrong or skipped in your last ${MAX_ATTEMPTS} exams. Read the right answer, then try the exam again in practice mode.`} />
      {drill.length > 0 && <MistakeDrill questions={drill} />}
      {recent.length === 0 ? <Empty title="Nothing here yet" hint="After you finish an exam with answer review, your mistakes appear here." /> : items.length === 0 ? <Empty title="No mistakes. Great work!" hint="You got everything right in your recent exams." /> : (
        <ol className="stagger space-y-3">
          {items.map(({ exam, examId, q }, i) => (
            <li key={i} className="card border-l-4 border-l-bad">
              <div className="mb-1 text-xs text-muted"><Link href={`/student/exams/${examId}`} className="hover:underline">{exam}</Link> · {q.selected ? "Wrong" : "Skipped"}</div>
              <p className="font-medium"><RichText text={q.body} /></p>
              <ul className="mt-3 space-y-1.5">
                {q.options.map((o: any, k: number) => {
                  const right = o.id === q.correct, mine = o.id === q.selected;
                  return (
                    <li key={o.id} className={cn("flex items-center gap-2 rounded-xl border px-3 py-2 text-sm", right ? "border-good/40 bg-good/10" : mine ? "border-bad/40 bg-bad/10" : "border-line")}>
                      <span className="w-5 shrink-0 font-medium text-muted">{optionLabel(q.label_style, k)}</span>
                      <span className="min-w-0 flex-1"><RichText text={o.body} /></span>
                      {mine && <span className="shrink-0 text-xs font-medium">Your pick</span>}
                      {right ? <Check size={16} className="shrink-0 text-good" aria-label="Correct answer" /> : mine ? <X size={16} className="shrink-0 text-bad" aria-label="Your wrong answer" /> : null}
                    </li>
                  );
                })}
              </ul>
              {q.explanation ? <div className="mt-3 rounded-2xl border border-brand/20 bg-brand/[0.06] p-3 text-sm"><div className="mb-1 text-xs font-semibold uppercase tracking-wider text-brand">Explanation</div><p className="whitespace-pre-wrap leading-relaxed"><RichText text={q.explanation} /></p></div> : null}
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
