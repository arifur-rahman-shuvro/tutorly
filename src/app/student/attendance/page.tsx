import { requireStudent } from "@/lib/auth";
import { Empty, PageHeader } from "@/components/ui";
import { fmtDate } from "@/lib/time";

export const metadata = { title: "Attendance" };

const LABEL: Record<string, string> = { present: "Present", late: "Late", absent: "Absent", excused: "Excused" };

export default async function StudentAttendance() {
  const { supabase, user } = await requireStudent();
  const { data } = await supabase.from("attendance").select("status, note, lecture_sessions(lecture_date, topic, groups(name))").eq("student_id", user.id).limit(500);
  const rows = ((data ?? []) as any[]).filter((r) => r.lecture_sessions).sort((a, b) => b.lecture_sessions.lecture_date.localeCompare(a.lecture_sessions.lecture_date));
  if (rows.length === 0) return <><PageHeader title="Attendance" /><Empty title="No attendance recorded yet" hint="It appears here after your teacher takes attendance." /></>;
  const c = { present: 0, late: 0, absent: 0, excused: 0 } as Record<string, number>;
  for (const r of rows) c[r.status]++;
  const counted = c.present + c.late + c.absent;
  const pct = counted ? Math.round(((c.present + c.late) / counted) * 100) : null;
  return (
    <>
      <PageHeader title="Attendance" subtitle="Excused days are not counted against you." />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="card"><div className="text-xs text-muted">Attendance</div><div className="text-2xl font-semibold">{pct === null ? "—" : `${pct}%`}</div></div>
        <div className="card"><div className="text-xs text-muted">Present</div><div className="text-2xl font-semibold">{c.present}</div></div>
        <div className="card"><div className="text-xs text-muted">Late</div><div className="text-2xl font-semibold">{c.late}</div></div>
        <div className="card"><div className="text-xs text-muted">Absent</div><div className="text-2xl font-semibold">{c.absent}</div></div>
      </div>
      <ul className="card-flat divide-y divide-line text-sm">
        {rows.slice(0, 100).map((r, i) => (
          <li key={i} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <span className="min-w-0 truncate"><b>{fmtDate(r.lecture_sessions.lecture_date + "T00:00:00+06:00")}</b> <span className="text-muted">· {r.lecture_sessions.groups?.name}{r.lecture_sessions.topic ? ` · ${r.lecture_sessions.topic}` : ""}</span></span>
            <span className={`badge shrink-0 ${r.status === "present" ? "badge-good" : r.status === "absent" ? "" : "badge-warn"}`}>{LABEL[r.status]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
