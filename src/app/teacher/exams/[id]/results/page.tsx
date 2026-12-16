import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { requireTeacher, type Row } from "@/lib/auth";
import { Empty, Field, Flash, PageHeader, ProgressBar, Section, Stat, StatusBadge } from "@/components/ui";
import { CopyButton, SubmitButton } from "@/components/client";
import { totalsByVersion } from "@/lib/data";
import { pickCounted, rankRows, summarize } from "@/lib/results";
import { examState, fmtDateTime, fmtDuration } from "@/lib/time";
import { fmtMarks, pct, type PageProps } from "@/lib/utils";
import { removeOverride, saveOverride } from "../../actions";

export const metadata = { title: "Exam results" };

export default async function ExamResults({ params, searchParams }: PageProps<{ id: string }>) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireTeacher();

  const { data: exam } = await supabase.from("exams").select("*").eq("id", id).maybeSingle();
  if (!exam) notFound();

  const [roster, atts, stats, overrides] = await Promise.all([
    supabase.rpc("exam_roster", { p_exam: id }),
    supabase.from("attempts").select("id, student_id, version_id, mode, status, score, correct, wrong, skipped, time_taken_s, started_at, submitted_at, deadline_at").eq("exam_id", id).order("started_at"),
    supabase.rpc("exam_question_stats", { p_exam: id }),
    supabase.from("exam_overrides").select("student_id, extra_attempts, window_end").eq("exam_id", id),
  ]);
  const rosterRows = (roster.data ?? []) as Row[];
  const attempts = (atts.data ?? []) as Row[];
  const submitted = attempts.filter((a) => a.status === "submitted");
  const graded = submitted.filter((a) => a.mode !== "practice");
  const practice = submitted.filter((a) => a.mode === "practice");
  const open = attempts.filter((a) => a.status === "in_progress");

  const studentIds = [...new Set(attempts.map((a) => a.student_id))];
  const { data: people } = studentIds.length ? await supabase.from("profiles").select("id, full_name, student_code, status").in("id", studentIds) : { data: [] as Row[] };
  const who = new Map((people ?? []).map((p) => [p.id as string, p as Row]));
  const totals = await totalsByVersion(supabase, attempts.map((a) => a.version_id));

  const counted = pickCounted(graded.map((a): Row & { student_id: string; started_at: string; score: number; time_taken_s: number | null } => ({ ...a, student_id: a.student_id, started_at: a.started_at, score: a.score, time_taken_s: a.time_taken_s })), exam.count_policy);
  const ranked = rankRows([...counted.values()]);
  const attemptsBy = new Map<string, number>();
  for (const a of graded) attemptsBy.set(a.student_id, (attemptsBy.get(a.student_id) ?? 0) + 1);
  const sum = summarize(ranked.map((r) => Number(r.score)));
  const notSubmitted = rosterRows.filter((r) => !r.submitted);
  const state = exam.status === "published" ? examState(exam) : exam.status;
  const missed = [...((stats.data ?? []) as Row[])].map((s): Row => ({ ...s, pct: pct(Number(s.correct), Number(s.attempts)) })).sort((a, b) => a.pct - b.pct);
  const ovr = (overrides.data ?? []) as Row[];

  return (
    <>
      <div className="mb-2"><Link href="/teacher/exams" className="link text-sm">← Exams</Link></div>
      <PageHeader title={exam.title}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><StatusBadge status={state} /><span>{exam.mode === "group" ? "Group competitive" : "Individual self-paced"}</span>{exam.window_end ? <span>· {fmtDateTime(exam.window_start)} to {fmtDateTime(exam.window_end)}</span> : null}</span>}
        actions={<><Link href={`/teacher/exams/${id}`} className="btn">Edit</Link><a href={`/teacher/exams/${id}/export`} className="btn" download><Download size={16} /> CSV</a></>} />
      <Flash ok={sp.ok} err={sp.err} />

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <Stat label="Assigned" value={rosterRows.length} />
        <Stat label="Submitted" value={rosterRows.filter((r) => r.submitted).length} tone="good" />
        <Stat label="Not submitted" value={notSubmitted.length} tone={notSubmitted.length ? "warn" : undefined} />
        <Stat label="Highest" value={sum.highest == null ? "—" : fmtMarks(sum.highest)} />
        <Stat label="Average" value={sum.average == null ? "—" : fmtMarks(Math.round(sum.average * 100) / 100)} />
        <Stat label="Lowest" value={sum.lowest == null ? "—" : fmtMarks(sum.lowest)} />
      </div>

      <Section title={exam.mode === "group" ? "Leaderboard" : "Results"}>
        {ranked.length === 0 ? <Empty title="No submissions yet" hint="Results appear here as students finish." /> : (
          <div className="card-flat overflow-x-auto">
            <table className="table">
              <thead><tr><th>#</th><th>Student</th><th>Score</th><th>%</th><th>Time</th><th>Attempts</th><th><span className="sr-only">Answer sheet</span></th></tr></thead>
              <tbody>
                {ranked.map((r) => {
                  const p = who.get(r.student_id);
                  const t = totals[r.version_id] ?? 0;
                  return (
                    <tr key={r.id}>
                      <td className="font-serif text-lg font-semibold">{r.rank}</td>
                      <td><Link href={`/teacher/students/${r.student_id}`} className="font-medium hover:underline">{p?.full_name ?? "Student"}</Link>{p?.status && p.status !== "active" ? <span className="ml-2"><StatusBadge status={p.status} /></span> : null}<div className="text-xs text-muted">{p?.student_code}</div></td>
                      <td className="whitespace-nowrap font-semibold">{fmtMarks(r.score)} <span className="font-normal text-muted">/ {fmtMarks(t)}</span></td>
                      <td className="w-28"><div className="mb-1 text-xs">{pct(Number(r.score), t)}%</div><ProgressBar value={pct(Number(r.score), t)} /></td>
                      <td className="whitespace-nowrap">{fmtDuration(r.time_taken_s)}</td>
                      <td>{attemptsBy.get(r.student_id) ?? 1}</td>
                      <td><Link href={`/teacher/exams/${id}/attempts/${r.id}`} className="link text-sm">Answer sheet</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 text-xs text-muted">Counting {exam.count_policy === "first" ? "each student's first attempt" : "each student's best attempt"}. Practice attempts are never included here.</p>
      </Section>

      {notSubmitted.length > 0 && (
        <Section title={`Not submitted (${notSubmitted.length})`} action={<CopyButton text={notSubmitted.map((r) => r.full_name).join("\n")} label="Copy names" />}>
          <ul className="card-flat divide-y divide-line text-sm">
            {notSubmitted.map((r) => (
              <li key={r.student_id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <Link href={`/teacher/students/${r.student_id}`} className="font-medium hover:underline">{r.full_name}</Link>
                <span className="text-xs text-muted">{r.in_progress ? "in progress" : r.practice_attempts > 0 ? `${r.practice_attempts} practice` : r.student_code}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {missed.length > 0 && (
        <Section title="Question analysis">
          <p className="mb-2 text-sm text-muted">Lowest scoring questions first. Good candidates to reteach.</p>
          <div className="card-flat overflow-x-auto">
            <table className="table">
              <thead><tr><th>Q</th><th>Question</th><th>Correct</th><th>Wrong</th><th>Skipped</th></tr></thead>
              <tbody>
                {missed.map((m) => (
                  <tr key={m.qpos}>
                    <td>{m.qpos}</td><td className="max-w-md"><span className="line-clamp-2">{m.body}</span></td>
                    <td className="w-40"><div className="mb-1 text-xs">{m.pct}% ({m.correct})</div><ProgressBar value={m.pct} tone={m.pct < 40 ? "bad" : m.pct < 70 ? "warn" : "good"} /></td>
                    <td>{m.wrong}</td><td>{m.skipped}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      <Section title="Exceptions">
        <p className="mb-3 text-sm text-muted">Give one student an extra attempt or a later closing time, for example after an excused absence.</p>
        <form action={saveOverride} className="card mb-3 grid gap-3 sm:grid-cols-[2fr_1fr_2fr_auto] sm:items-end">
          <input type="hidden" name="id" value={id} />
          <Field label="Student"><select name="student" className="input" required defaultValue=""><option value="" disabled>Choose…</option>{rosterRows.map((r) => <option key={r.student_id} value={r.student_id}>{r.full_name}</option>)}</select></Field>
          <Field label="Extra attempts"><input name="extra" type="number" min={0} max={10} defaultValue={1} className="input" /></Field>
          <Field label="Closes later (optional)"><input name="window_end" type="datetime-local" className="input" /></Field>
          <SubmitButton>Save</SubmitButton>
        </form>
        {ovr.length > 0 && (
          <ul className="card-flat divide-y divide-line text-sm">
            {ovr.map((o) => (
              <li key={o.student_id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <span>{rosterRows.find((r) => r.student_id === o.student_id)?.full_name ?? "Student"} · +{o.extra_attempts} attempt{o.extra_attempts === 1 ? "" : "s"}{o.window_end ? ` · until ${fmtDateTime(o.window_end)}` : ""}</span>
                <form action={removeOverride}><input type="hidden" name="id" value={id} /><input type="hidden" name="student" value={o.student_id} /><button className="btn btn-ghost btn-sm">Remove</button></form>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <details className="mt-6">
        <summary className="cursor-pointer text-sm font-medium text-muted">All attempts ({attempts.length}) · {practice.length} practice · {open.length} in progress</summary>
        <div className="card-flat mt-2 overflow-x-auto">
          <table className="table">
            <thead><tr><th>Student</th><th>Mode</th><th>Score</th><th>Time</th><th>Started</th><th>Status</th></tr></thead>
            <tbody>
              {[...attempts].reverse().map((a) => (
                <tr key={a.id}>
                  <td>{who.get(a.student_id)?.full_name ?? "Student"}</td><td className="capitalize">{a.mode}</td>
                  <td>{a.status === "submitted" ? <Link href={`/teacher/exams/${id}/attempts/${a.id}`} className="link">{fmtMarks(a.score)} / {fmtMarks(totals[a.version_id])}</Link> : "—"}</td>
                  <td>{fmtDuration(a.time_taken_s)}</td><td className="whitespace-nowrap">{fmtDateTime(a.started_at)}</td><td><StatusBadge status={a.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
