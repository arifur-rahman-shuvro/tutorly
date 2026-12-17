import Link from "next/link";
import { requireStudent } from "@/lib/auth";
import { Empty, PageHeader, StatusBadge } from "@/components/ui";
import { fmtDateTime } from "@/lib/time";

export const metadata = { title: "Homework" };

export default async function StudentHomework() {
  const { supabase } = await requireStudent();
  const [{ data: hw }, { data: subs }] = await Promise.all([
    supabase.from("homework").select("id, title, subject, deadline, allow_late, created_at").order("created_at", { ascending: false }).limit(200),
    supabase.from("homework_submissions").select("homework_id, status, attempt_no").order("attempt_no", { ascending: false }),
  ]);
  const latest = new Map<string, string>();
  for (const s of subs ?? []) if (!latest.has(s.homework_id)) latest.set(s.homework_id, s.status);
  const rows = hw ?? [];
  return (
    <>
      <PageHeader title="Homework" />
      {rows.length === 0 ? <Empty title="No homework" hint="Tasks from your teacher will appear here." /> : (
        <ul className="card-flat divide-y divide-line">
          {rows.map((h) => {
            const st = latest.get(h.id);
            const late = h.deadline && new Date(h.deadline).getTime() < Date.now() && !h.allow_late;
            return (
              <li key={h.id}><Link href={`/student/homework/${h.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-sunken">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{h.title}</div>
                  <div className="truncate text-sm text-muted">{[h.subject, h.deadline ? `${late ? "was due" : "due"} ${fmtDateTime(h.deadline)}` : "no deadline"].filter(Boolean).join(" · ")}</div>
                </div>
                {st ? <StatusBadge status={st} /> : late ? <span className="badge badge-bad">Missed</span> : <span className="badge badge-warn">To do</span>}
              </Link></li>
            );
          })}
        </ul>
      )}
    </>
  );
}
