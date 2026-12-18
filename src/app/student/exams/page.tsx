import Link from "next/link";
import { requireStudent, type Row } from "@/lib/auth";
import { ChevronRight, ClipboardList, Timer } from "lucide-react";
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
              <h2 className="mb-3 text-base font-semibold sm:text-lg">{label}</h2>
              <ul className="stagger grid gap-3 sm:grid-cols-2">
                {l.map((e) => (
                  <li key={e.id}><Link href={`/student/exams/${e.id}`} className="card card-hover flex h-full items-center gap-3 !p-4">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand/10 text-brand">{e.kind === "quiz" ? <Timer size={20} aria-hidden /> : <ClipboardList size={20} aria-hidden />}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2"><span className="truncate font-semibold">{e.title}</span></div>
                      <div className="truncate text-xs text-muted"><span className="capitalize">{e.kind}</span>{e.subject ? ` · ${e.subject}` : ""}{e.duration_minutes ? ` · ${e.duration_minutes} min` : ""}</div>
                      <div className="truncate text-xs text-muted">{e.window_start ? `${fmtDateTime(e.window_start)} to ${fmtDateTime(e.window_end)}` : "Take it any time"}</div>
                    </div>
                    {resume.has(e.id) ? <span className="badge badge-warn">Resume</span> : finished.has(e.id) ? <StatusBadge status="submitted" /> : <StatusBadge status={e.state} />}
                    <ChevronRight size={16} className="shrink-0 text-muted" aria-hidden />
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
