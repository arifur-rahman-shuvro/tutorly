import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStudent, type Row } from "@/lib/auth";
import { Empty, Flash, PageHeader, Section, StatusBadge } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { examState, fmtDateTime, fmtDuration } from "@/lib/time";
import { cn, fmtMarks, type PageProps } from "@/lib/utils";
import { startExam } from "../actions";

export const metadata = { title: "Exam" };
export const dynamic = "force-dynamic";

export default async function StudentExam({ params, searchParams }: PageProps<{ id: string }>) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireStudent();

  const { data: exam } = await supabase.from("exams").select("*").eq("id", id).maybeSingle();
  if (!exam) notFound();
  const [{ data: st }, { data: mine }, { data: board }] = await Promise.all([
    supabase.rpc("exam_status_for_me", { p_exam: id }),
    supabase.rpc("my_attempts", { p_exam: id }),
    supabase.rpc("exam_leaderboard", { p_exam: id }),
  ]);
  const attempts = (mine ?? []) as Row[];
  const resume = attempts.find((a) => a.status === "in_progress");
  const effectiveEnd = st?.effective_end ?? exam.window_end;
  const state = examState({ window_start: exam.window_start, window_end: effectiveEnd });
  const left: number = st?.attempts_left ?? 0;
  const practiceOnly = state === "closed";

  let cta: React.ReactNode;
  if (resume) cta = <form action={startExam}><input type="hidden" name="exam" value={id} /><SubmitButton pendingText="Opening…">Resume exam</SubmitButton></form>;
  else if (state === "upcoming") cta = <div className="badge badge-warn">Opens {fmtDateTime(exam.window_start)}</div>;
  else if (practiceOnly) cta = <form action={startExam}><input type="hidden" name="exam" value={id} /><SubmitButton pendingText="Starting…">Start practice</SubmitButton></form>;
  else if (left > 0) cta = <form action={startExam}><input type="hidden" name="exam" value={id} /><SubmitButton pendingText="Starting…">{attempts.some((a) => a.mode !== "practice") ? "Start another attempt" : "Start exam"}</SubmitButton></form>;
  else cta = <div className="badge">You have used all your attempts</div>;

  const rows: [string, string][] = [
    ["Type", `${exam.kind === "quiz" ? "Quiz" : "Exam"}${exam.subject ? ` · ${exam.subject}` : ""}`],
    ["Time", exam.duration_minutes ? `${exam.duration_minutes} minutes once you start` : "No timer"],
    ["Opens", exam.window_start ? fmtDateTime(exam.window_start) : "Any time"],
    ["Closes", effectiveEnd ? fmtDateTime(effectiveEnd) : "No closing time"],
    ["Attempts", practiceOnly ? "Practice is unlimited" : `${left} left of ${exam.attempt_limit}${exam.mode === "group" ? ` · your ${exam.count_policy === "first" ? "first" : "best"} attempt counts` : ""}`],
  ];
  if (Number(exam.negative_marks) > 0) rows.push(["Negative marking", `A wrong answer loses ${fmtMarks(exam.negative_marks)} of that question's marks`]);

  return (
    <>
      <div className="mb-2"><Link href="/student/exams" className="link text-sm">← Exams</Link></div>
      <PageHeader title={exam.title} subtitle={<StatusBadge status={state} />} />
      <Flash ok={sp.ok} err={sp.err} />

      {practiceOnly && <div className="mb-4 rounded-2xl border border-brand/30 bg-brand/10 px-4 py-3 text-sm">The competitive window has ended. You can practise as often as you like. Practice never changes the leaderboard or official results.</div>}

      <div className="glass mb-6 rounded-3xl p-5 shadow-pop sm:p-6">
        <dl className="grid gap-4 sm:grid-cols-2">
          {rows.map(([k, v]) => <div key={k}><dt className="text-xs font-medium uppercase tracking-wide text-muted">{k}</dt><dd className="mt-0.5 text-sm font-medium">{v}</dd></div>)}
        </dl>
        {exam.instructions ? <div className="mt-4 border-t border-line pt-4"><div className="text-xs font-medium uppercase tracking-wide text-muted">Instructions</div><p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{exam.instructions}</p></div> : null}
        <div className="mt-6 [&_.btn]:btn-lg">{cta}</div>
      </div>

      {board && board.length > 0 && (
        <Section title="Leaderboard">
          <ol className="card-flat divide-y divide-line">
            {(board as Row[]).map((r) => (
              <li key={r.attempt_id} className={cn("flex items-center gap-3 px-4 py-2.5", r.is_me && "bg-brand/10")}>
                <span className="w-8 text-lg font-semibold tabular-nums">{r.rank}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{r.student_name}{r.is_me ? " (you)" : ""}</span>
                <span className="text-sm text-muted">{fmtDuration(r.time_taken_s)}</span>
                <span className="w-20 text-right font-semibold">{fmtMarks(r.score)}<span className="font-normal text-muted"> / {fmtMarks(r.total_marks)}</span></span>
              </li>
            ))}
          </ol>
        </Section>
      )}

      <Section title="Your attempts">
        {attempts.length === 0 ? <Empty title="No attempts yet" /> : (
          <ul className="card-flat divide-y divide-line">
            {attempts.map((a) => (
              <li key={a.id}>
                {a.status === "submitted" ? (
                  <Link href={`/student/exams/${id}/result/${a.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-sunken">
                    <div><div className="font-medium capitalize">{a.mode === "selfpaced" ? "Self-paced" : a.mode}</div><div className="text-sm text-muted">{fmtDateTime(a.submitted_at)}</div></div>
                    <div className="font-semibold">{a.level === "none" ? <span className="badge">Result pending</span> : <>{fmtMarks(a.score)}<span className="font-normal text-muted"> / {fmtMarks(a.total_marks)}</span></>}</div>
                  </Link>
                ) : <div className="px-4 py-3"><StatusBadge status="in_progress" /></div>}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
