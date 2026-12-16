import Link from "next/link";
import { requireTeacher, type Row } from "@/lib/auth";
import { Empty, Flash, PageHeader, StatusBadge } from "@/components/ui";
import { timeAgo } from "@/lib/time";
import type { Search } from "@/lib/utils";

export const metadata = { title: "Problem Box" };

export default async function TeacherProblems({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const view = typeof sp.view === "string" ? sp.view : "pending";
  const { supabase } = await requireTeacher();
  let q = supabase.from("problems").select("id, subject, body, status, created_at, archived_at, student_id, profiles(full_name)").order("created_at", { ascending: view === "pending" }).limit(300);
  q = view === "archived" ? q.not("archived_at", "is", null) : q.is("archived_at", null);
  if (view === "pending" || view === "answered") q = q.eq("status", view);
  const { data } = await q;
  const rows = (data ?? []) as Row[];
  const tabs = [["pending", "Needs reply"], ["answered", "Answered"], ["all", "All"], ["archived", "Archived"]];
  return (
    <>
      <PageHeader title="Problem Box" />
      <Flash ok={sp.ok} err={sp.err} />
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Filter">{tabs.map(([k, l]) => <Link key={k} href={`/teacher/problems?view=${k}`} className={`btn btn-sm ${view === k ? "btn-primary" : ""}`}>{l}</Link>)}</nav>
      {rows.length === 0 ? <Empty title={view === "pending" ? "All caught up" : "Nothing here"} hint="Student questions appear here." /> : (
        <ul className="card-flat divide-y divide-line">
          {rows.map((p) => (
            <li key={p.id}><Link href={`/teacher/problems/${p.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-sunken">
              <div className="min-w-0 flex-1"><div className="truncate font-medium">{p.profiles?.full_name}{p.subject ? ` · ${p.subject}` : ""}</div><div className="truncate text-sm text-muted">{p.body}</div></div>
              <div className="flex shrink-0 flex-col items-end gap-1"><StatusBadge status={p.status} /><span className="text-xs text-muted">{timeAgo(p.created_at)}</span></div>
            </Link></li>
          ))}
        </ul>
      )}
    </>
  );
}
