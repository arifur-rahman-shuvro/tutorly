import Link from "next/link";
import { requireTeacher } from "@/lib/auth";
import { Empty, Field, PageHeader } from "@/components/ui";
import { todayDhaka } from "@/lib/time";
import type { Search } from "@/lib/utils";

export const metadata = { title: "Attendance" };

export default async function AttendanceReport({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase } = await requireTeacher();
  const today = todayDhaka();
  const month = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : today.slice(0, 7);
  const { data: groups } = await supabase.from("groups").select("id, name").is("archived_at", null).order("name");
  const gs = groups ?? [];
  if (gs.length === 0) return <><PageHeader title="Attendance" /><Empty title="Create a batch first" action={<Link href="/teacher/groups" className="btn btn-primary">Go to batches</Link>} /></>;
  const group = gs.find((g) => g.id === sp.group) ?? gs[0];
  const [y, m] = month.split("-").map(Number);
  const from = `${month}-01`;
  const to = `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;

  const [{ data: rows }, { data: members }, { count: held }] = await Promise.all([
    supabase.rpc("attendance_summary", { p_group: group.id, p_from: from, p_to: to }),
    supabase.from("group_members").select("student_id, profiles(full_name, student_code, status)").eq("group_id", group.id).is("left_at", null),
    supabase.from("lecture_sessions").select("id", { count: "exact", head: true }).eq("group_id", group.id).gte("lecture_date", from).lte("lecture_date", to).in("status", ["held", "makeup"]),
  ]);
  const sum = new Map(((rows ?? []) as any[]).map((r) => [r.student_id, r]));
  const roster = ((members ?? []) as any[]).filter((x) => x.profiles?.status === "active").sort((a, b) => a.profiles.full_name.localeCompare(b.profiles.full_name));

  return (
    <>
      <PageHeader title="Attendance" subtitle="Monthly report per batch. Percentage = (present + late) / (present + late + absent); excused days are not counted." />
      <form className="mb-4 flex flex-wrap items-end gap-2" method="get">
        <Field label="Batch"><select name="group" defaultValue={group.id} className="input">{gs.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
        <Field label="Month"><input type="month" name="month" defaultValue={month} className="input" /></Field>
        <button className="btn">Show</button>
      </form>
      <div className="mb-3 text-sm text-muted">{held ?? 0} class{held === 1 ? "" : "es"} held this month.</div>
      {roster.length === 0 ? <Empty title="No active students in this batch" /> : (
        <div className="card-flat overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-sunken text-left text-xs text-muted"><tr><th className="px-4 py-2">Student</th><th className="px-2 py-2">Present</th><th className="px-2 py-2">Late</th><th className="px-2 py-2">Absent</th><th className="px-2 py-2">Excused</th><th className="px-4 py-2 text-right">Attendance</th></tr></thead>
            <tbody className="divide-y divide-line">
              {roster.map((r) => {
                const x: any = sum.get(r.student_id);
                const counted = x ? Number(x.present) + Number(x.late) + Number(x.absent) : 0;
                const pct = counted ? Math.round(((Number(x.present) + Number(x.late)) / counted) * 100) : null;
                return (
                  <tr key={r.student_id}>
                    <td className="px-4 py-2"><Link href={`/teacher/students/${r.student_id}`} className="hover:underline">{r.profiles.full_name}</Link> <span className="text-xs text-muted">{r.profiles.student_code}</span></td>
                    <td className="px-2 py-2">{x?.present ?? 0}</td><td className="px-2 py-2">{x?.late ?? 0}</td><td className="px-2 py-2">{x?.absent ?? 0}</td><td className="px-2 py-2">{x?.excused ?? 0}</td>
                    <td className={`px-4 py-2 text-right font-semibold ${pct !== null && pct < 75 ? "text-red-600" : ""}`}>{pct === null ? "—" : `${pct}%`}</td>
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
