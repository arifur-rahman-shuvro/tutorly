import Link from "next/link";
import { requireStudent, type Row } from "@/lib/auth";
import { Empty, PageHeader, StatusBadge } from "@/components/ui";
import { examState, fmtDateTime } from "@/lib/time";

export const metadata = { title: "Quiz & Exams" };
export const dynamic = "force-dynamic";

export default async function StudentExams() {
  const { supabase } = await requireStudent();
  const [{ data: exams }, { data: mine }] = await Promise.all([
    supabase.from("exams").select("id, title, kind, mode, subject, window_start, window_end, duration_minutes").order("window_start", { ascending: false, nullsFirst: true }),
    supabase.rpc("my_attempts"),
  ]);
  const attempts = (mine ?? []) as Row[];
  const resume = new Set(attempts.filter((a) => a.status === "in_progress").map((a) => a.exam_id));
  const finished = new Set(attempts.filter((a) => a.status === "submitted" && a.mode !== "practice").map((a) => a.exam_id));

  const list = (exams ?? []).map((e) => ({ ...e, state: examState(e) }));
  const groups: [string, typeof list][] = [
    ["Open now", list.filter((e) => e.state === "open")],
    ["Upcoming", list.filter((e) => e.state === "upcoming")],
    ["Closed · practice available", list.filter((e) => e.state === "closed")],
  ];

  return (
    <>
      <PageHeader title="Quiz & Exams" />
      {list.length === 0 ? <Empty title="No exams yet" hint="When your teacher assigns a quiz or exam, it will appear here." /> : (
        <div className="space-y-6">
          {groups.filter(([, l]) => l.length).map(([label, l]) => (
            <section key={label}>
              <h2 className="mb-2 text-lg font-semibold">{label}</h2>
              <ul className="card-flat divide-y divide-line">
                {l.map((e) => (
                  <li key={e.id}><Link href={`/student/exams/${e.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-sunken">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2"><span className="truncate font-medium">{e.title}</span><span className="badge">{e.kind}</span></div>
                      <div className="truncate text-sm text-muted">{e.subject ? `${e.subject} · ` : ""}{e.window_start ? `${fmtDateTime(e.window_start)} to ${fmtDateTime(e.window_end)}` : "Take it any time"}{e.duration_minutes ? ` · ${e.duration_minutes} min` : ""}</div>
                    </div>
                    {resume.has(e.id) ? <span className="badge badge-warn">Resume</span> : finished.has(e.id) ? <StatusBadge status="submitted" /> : <StatusBadge status={e.state} />}
                  </Link></li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
