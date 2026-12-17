import Link from "next/link";
import { requireTeacher } from "@/lib/auth";
import { Empty, Field, PageHeader } from "@/components/ui";
import { totalsByVersion } from "@/lib/data";
import { pct, taka, type Search } from "@/lib/utils";

export const metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase } = await requireTeacher();
  const { data: groups } = await supabase.from("groups").select("id, name").is("archived_at", null).order("name");
  const gs = groups ?? [];
  if (gs.length === 0) return <><PageHeader title="Reports" /><Empty title="Create a batch first" action={<Link href="/teacher/groups" className="btn btn-primary">Go to batches</Link>} /></>;
  const group = gs.find((g) => g.id === sp.group) ?? gs[0];

  const { data: mem } = await supabase.from("group_members").select("student_id, profiles(full_name, student_code, status)").eq("group_id", group.id).is("left_at", null);
  const roster = ((mem ?? []) as any[]).filter((m) => m.profiles?.status === "active").sort((a, b) => a.profiles.full_name.localeCompare(b.profiles.full_name));
  const ids = roster.map((m) => m.student_id);

  const [{ data: att }, { data: attempts }, { data: subs }, { data: dues }, { data: syl }] = await Promise.all([
    supabase.rpc("attendance_summary", { p_group: group.id, p_from: "2000-01-01", p_to: "2100-01-01" }),
    ids.length ? supabase.from("attempts").select("student_id, version_id, score").in("student_id", ids).eq("status", "submitted").neq("mode", "practice").limit(3000) : Promise.resolve({ data: [] as any[] }),
    ids.length ? supabase.from("homework_submissions").select("student_id, homework_id").in("student_id", ids).limit(3000) : Promise.resolve({ data: [] as any[] }),
    supabase.rpc("fee_dues", { p_group: group.id }),
    supabase.from("groups").select("course_id").eq("id", group.id).single(),
  ]);
  const totals = await totalsByVersion(supabase, (attempts ?? []).map((a: any) => a.version_id));
  const attOf = new Map(((att ?? []) as any[]).map((r) => [r.student_id, r]));
  const dueOf = new Map(((dues ?? []) as any[]).map((r) => [r.student_id, r]));
  const examPcts = new Map<string, number[]>();
  for (const a of (attempts ?? []) as any[]) examPcts.set(a.student_id, [...(examPcts.get(a.student_id) ?? []), pct(Number(a.score), totals[a.version_id] ?? 0)]);
  const hwCount = new Map<string, Set<string>>();
  for (const h of (subs ?? []) as any[]) hwCount.set(h.student_id, (hwCount.get(h.student_id) ?? new Set()).add(h.homework_id));

  let coverage: string | null = null;
  if (syl?.course_id) {
    const [{ data: chs }, { data: prog }] = await Promise.all([
      supabase.from("chapters").select("topics(id)").eq("course_id", syl.course_id),
      supabase.from("topic_progress").select("topic_id").eq("group_id", group.id),
    ]);
    const total = ((chs ?? []) as any[]).reduce((n, c) => n + c.topics.length, 0);
    coverage = total ? `${prog?.length ?? 0}/${total} topics covered (${pct(prog?.length ?? 0, total)}%)` : null;
  }

  return (
    <>
      <PageHeader title="Reports" subtitle="Batch overview. Open a student for a printable progress report." />
      <form method="get" className="mb-3 flex flex-wrap items-end gap-2">
        <Field label="Batch"><select name="group" defaultValue={group.id} className="input">{gs.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
        <button className="btn">Show</button>
      </form>
      {coverage ? <p className="mb-3 text-sm text-muted">Syllabus: {coverage}</p> : null}
      {roster.length === 0 ? <Empty title="No active students in this batch" /> : (
        <div className="card-flat overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-sunken text-left text-xs text-muted"><tr><th className="px-4 py-2">Student</th><th className="px-2 py-2 text-right">Attendance</th><th className="px-2 py-2 text-right">Exam avg</th><th className="px-2 py-2 text-right">Homework</th><th className="px-4 py-2 text-right">Fee due</th></tr></thead>
            <tbody className="divide-y divide-line">
              {roster.map((m) => {
                const a: any = attOf.get(m.student_id);
                const counted = a ? Number(a.present) + Number(a.late) + Number(a.absent) : 0;
                const ap = counted ? Math.round(((Number(a.present) + Number(a.late)) / counted) * 100) : null;
                const ex = examPcts.get(m.student_id) ?? [];
                const d: any = dueOf.get(m.student_id);
                return (
                  <tr key={m.student_id}>
                    <td className="px-4 py-2"><Link href={`/teacher/students/${m.student_id}/report`} className="font-medium hover:underline">{m.profiles.full_name}</Link><div className="text-xs text-muted">{m.profiles.student_code}</div></td>
                    <td className={`px-2 py-2 text-right ${ap !== null && ap < 75 ? "font-semibold text-red-600" : ""}`}>{ap === null ? "—" : `${ap}%`}</td>
                    <td className="px-2 py-2 text-right">{ex.length ? `${Math.round(ex.reduce((x, y) => x + y, 0) / ex.length)}%` : "—"}</td>
                    <td className="px-2 py-2 text-right">{hwCount.get(m.student_id)?.size ?? 0} done</td>
                    <td className={`px-4 py-2 text-right ${d && Number(d.outstanding) > 0 ? "font-semibold text-red-600" : ""}`}>{d ? (Number(d.outstanding) > 0 ? taka(d.outstanding) : "—") : "no fee"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
