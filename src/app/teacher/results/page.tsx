import Link from "next/link";
import { requireTeacher, type Row } from "@/lib/auth";
import { Empty, PageHeader, ProgressBar, StatusBadge } from "@/components/ui";
import { totalsByVersion } from "@/lib/data";
import { pickCounted } from "@/lib/results";
import { fmtDate } from "@/lib/time";
import { pct, type Search } from "@/lib/utils";

export const metadata = { title: "Results" };

export default async function ResultsOverview({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const view = sp.view === "students" || sp.view === "groups" ? sp.view : "exams";
  const { supabase } = await requireTeacher();

  const [{ data: exams }, { data: atts }, { data: people }, { data: members }, { data: groups }] = await Promise.all([
    supabase.from("exams").select("id, title, status, mode, count_policy, window_end, created_at").neq("status", "draft").order("created_at", { ascending: false }),
    supabase.from("attempts").select("id, exam_id, student_id, version_id, score, time_taken_s, started_at").eq("status", "submitted").neq("mode", "practice").limit(10000),
    supabase.from("profiles").select("id, full_name, student_code, status").eq("role", "student"),
    supabase.from("group_members").select("group_id, student_id").is("left_at", null),
    supabase.from("groups").select("id, name").is("archived_at", null).order("name"),
  ]);
  const attempts = (atts ?? []) as Row[];
  const totals = await totalsByVersion(supabase, attempts.map((a) => a.version_id));
  const policy = new Map((exams ?? []).map((e) => [e.id, e.count_policy as "first" | "best"]));

  // One counted attempt per student per exam, as a percentage.
  const percentByStudent = new Map<string, number[]>();
  const perExam = new Map<string, { n: number; sum: number }>();
  const byExam = new Map<string, Row[]>();
  for (const a of attempts) byExam.set(a.exam_id, [...(byExam.get(a.exam_id) ?? []), a]);
  for (const [examId, list] of byExam) {
    for (const c of pickCounted(list as any, policy.get(examId) ?? "first").values()) {
      const p = pct(Number(c.score), totals[(c as Row).version_id] ?? 0);
      percentByStudent.set(c.student_id, [...(percentByStudent.get(c.student_id) ?? []), p]);
      const e = perExam.get(examId) ?? { n: 0, sum: 0 };
      perExam.set(examId, { n: e.n + 1, sum: e.sum + p });
    }
  }
  const avg = (v: number[]) => (v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null);

  const tabs = [["exams", "Exam-wise"], ["students", "Student-wise"], ["groups", "Group-wise"]] as const;

  return (
    <>
      <PageHeader title="Results" subtitle="Averages use each student's counted attempt per exam. Practice is excluded." />
      <div className="mb-4 flex flex-wrap gap-2">{tabs.map(([k, l]) => <Link key={k} href={`/teacher/results?view=${k}`} className={`btn btn-sm ${view === k ? "btn-primary" : ""}`}>{l}</Link>)}</div>

      {view === "exams" && ((exams ?? []).length === 0 ? <Empty title="No published exams yet" /> : (
        <div className="card-flat overflow-x-auto"><table className="table">
          <thead><tr><th>Exam</th><th>Status</th><th>Submitted</th><th>Average</th><th>Closed</th></tr></thead>
          <tbody>{(exams ?? []).map((e) => {
            const s = perExam.get(e.id);
            return <tr key={e.id}>
              <td><Link href={`/teacher/exams/${e.id}/results`} className="font-medium hover:underline">{e.title}</Link></td>
              <td><StatusBadge status={e.status} /></td><td>{s?.n ?? 0}</td>
              <td className="w-44">{s ? <><div className="mb-1 text-xs">{Math.round(s.sum / s.n)}%</div><ProgressBar value={Math.round(s.sum / s.n)} /></> : "—"}</td>
              <td className="whitespace-nowrap text-muted">{e.window_end ? fmtDate(e.window_end) : "self-paced"}</td>
            </tr>;
          })}</tbody></table></div>
      ))}

      {view === "students" && (() => {
        const rows = (people ?? []).filter((p) => p.status !== "removed").map((p) => ({ ...p, v: percentByStudent.get(p.id) ?? [] })).sort((a, b) => (avg(b.v) ?? -1) - (avg(a.v) ?? -1));
        return rows.length === 0 ? <Empty title="No students yet" /> : (
          <div className="card-flat overflow-x-auto"><table className="table">
            <thead><tr><th>Student</th><th>Exams</th><th>Average</th></tr></thead>
            <tbody>{rows.map((p) => <tr key={p.id}>
              <td><Link href={`/teacher/students/${p.id}`} className="font-medium hover:underline">{p.full_name}</Link>{p.status !== "active" ? <span className="ml-2"><StatusBadge status={p.status} /></span> : null}<div className="text-xs text-muted">{p.student_code}</div></td>
              <td>{p.v.length}</td>
              <td className="w-44">{p.v.length ? <><div className="mb-1 text-xs">{avg(p.v)}%</div><ProgressBar value={avg(p.v)!} /></> : "—"}</td>
            </tr>)}</tbody></table></div>
        );
      })()}

      {view === "groups" && (() => {
        const rows = (groups ?? []).map((g) => {
          const ids = (members ?? []).filter((m) => m.group_id === g.id).map((m) => m.student_id);
          const all = ids.flatMap((id) => percentByStudent.get(id) ?? []);
          return { ...g, students: ids.length, v: all };
        });
        return rows.length === 0 ? <Empty title="No groups yet" /> : (
          <div className="card-flat overflow-x-auto"><table className="table">
            <thead><tr><th>Group</th><th>Students</th><th>Results counted</th><th>Average</th></tr></thead>
            <tbody>{rows.map((g) => <tr key={g.id}>
              <td><Link href={`/teacher/groups/${g.id}`} className="font-medium hover:underline">{g.name}</Link></td><td>{g.students}</td><td>{g.v.length}</td>
              <td className="w-44">{g.v.length ? <><div className="mb-1 text-xs">{avg(g.v)}%</div><ProgressBar value={avg(g.v)!} /></> : "—"}</td>
            </tr>)}</tbody></table></div>
        );
      })()}
    </>
  );
}
