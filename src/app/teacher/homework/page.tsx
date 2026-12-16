import Link from "next/link";
import { Plus } from "lucide-react";
import { requireTeacher } from "@/lib/auth";
import { Empty, Flash, PageHeader } from "@/components/ui";
import { targetSummaries } from "@/lib/data";
import { fmtDateTime } from "@/lib/time";
import type { Search } from "@/lib/utils";

export const metadata = { title: "Homework" };

export default async function HomeworkList({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase } = await requireTeacher();
  const [{ data: hw }, { data: subs }] = await Promise.all([
    supabase.from("homework").select("id, title, subject, deadline, created_at").order("created_at", { ascending: false }).limit(300),
    supabase.from("homework_submissions").select("homework_id, student_id, status"),
  ]);
  const rows = hw ?? [];
  const summaries = await targetSummaries(supabase, "homework_id", rows.map((r) => r.id));
  const stat = new Map<string, { students: Set<string>; review: number }>();
  for (const s of subs ?? []) {
    const e = stat.get(s.homework_id) ?? { students: new Set<string>(), review: 0 };
    e.students.add(s.student_id);
    if (s.status === "submitted") e.review++;
    stat.set(s.homework_id, e);
  }
  return (
    <>
      <PageHeader title="Homework" actions={<Link href="/teacher/homework/new" className="btn btn-primary"><Plus size={16} /> Assign homework</Link>} />
      <Flash ok={sp.ok} err={sp.err} />
      {rows.length === 0 ? <Empty title="No homework yet" hint="Assign a task, set a deadline, and review what comes back." action={<Link href="/teacher/homework/new" className="btn btn-primary">Assign homework</Link>} /> : (
        <ul className="card-flat divide-y divide-line">
          {rows.map((h) => {
            const s = stat.get(h.id);
            const late = h.deadline && new Date(h.deadline).getTime() < Date.now();
            return (
              <li key={h.id}><Link href={`/teacher/homework/${h.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-sunken">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{h.title}</div>
                  <div className="truncate text-sm text-muted">{summaries[h.id]} · {h.deadline ? `${late ? "was due" : "due"} ${fmtDateTime(h.deadline)}` : "no deadline"}</div>
                </div>
                <div className="flex shrink-0 items-center gap-2 text-sm">
                  <span className="badge">{s?.students.size ?? 0} submitted</span>
                  {s?.review ? <span className="badge badge-warn">{s.review} to review</span> : null}
                </div>
              </Link></li>
            );
          })}
        </ul>
      )}
    </>
  );
}
