import Link from "next/link";
import { requireStudent, type Row } from "@/lib/auth";
import { Empty, PageHeader, Ring, Section, Spark } from "@/components/ui";
import { fmtDateTime, fmtDuration } from "@/lib/time";
import { fmtMarks, pct } from "@/lib/utils";

export const metadata = { title: "My Results" };
export const dynamic = "force-dynamic";

export default async function StudentResults() {
  const { supabase } = await requireStudent();
  const { data } = await supabase.rpc("my_attempts");
  const all = ((data ?? []) as Row[]).filter((a) => a.status === "submitted");
  const official = all.filter((a) => a.mode !== "practice");
  const practice = all.filter((a) => a.mode === "practice");
  const visible = official.filter((a) => a.level !== "none" && a.total_marks > 0);
  const percents = [...visible].reverse().map((a) => pct(Number(a.score), Number(a.total_marks)));
  const avg = percents.length ? Math.round(percents.reduce((x, y) => x + y, 0) / percents.length) : null;

  const row = (a: Row) => (
    <li key={a.id}>
      <Link href={`/student/exams/${a.exam_id}/result/${a.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-sunken">
        <div className="min-w-0"><div className="truncate font-medium">{a.exam_title}</div><div className="text-sm text-muted">{fmtDateTime(a.submitted_at)}{a.level !== "none" ? ` · ${fmtDuration(a.time_taken_s)}` : ""}</div></div>
        {a.level === "none" ? <span className="badge">Pending</span> : <div className="shrink-0 text-lg font-semibold tabular-nums">{fmtMarks(a.score)}<span className="text-sm font-normal text-muted"> / {fmtMarks(a.total_marks)}</span></div>}
      </Link>
    </li>
  );

  return (
    <>
      <PageHeader title="My Results" />
      {all.length === 0 ? <Empty title="No results yet" hint="Finish an exam and your marks will appear here." /> : (
        <>
          <div className="stagger mb-7 grid gap-3 sm:grid-cols-3">
            <div className="card flex items-center gap-4">{avg == null ? null : <Ring value={avg} label="Average score" />}<div><div className="text-xs font-medium text-muted">Average</div><div className="mt-1 text-3xl font-semibold tabular-nums">{avg == null ? "—" : `${avg}%`}</div></div></div>
            <div className="card"><div className="text-xs font-medium text-muted">Exams taken</div><div className="mt-1 text-3xl font-semibold tabular-nums">{official.length}</div></div>
            <div className="card"><div className="text-xs font-medium text-muted">Progress</div><div className="mt-2"><Spark values={percents} label="Your score percentage over time" /></div></div>
          </div>
          <Section title="Exam results">{official.length === 0 ? <div className="card text-sm text-muted">Only practice so far.</div> : <ul className="card-flat divide-y divide-line">{official.map(row)}</ul>}</Section>
          {practice.length > 0 && <Section title="Practice history"><ul className="card-flat divide-y divide-line">{practice.map(row)}</ul></Section>}
        </>
      )}
    </>
  );
}
