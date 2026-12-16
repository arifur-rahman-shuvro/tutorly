import Link from "next/link";
import { Plus } from "lucide-react";
import { requireTeacher } from "@/lib/auth";
import { Empty, Flash, PageHeader, StatusBadge } from "@/components/ui";
import { targetSummaries } from "@/lib/data";
import { examState, fmtDateTime } from "@/lib/time";
import type { Search } from "@/lib/utils";

export const metadata = { title: "Quiz & Exams" };

const TABS = [
  ["all", "All"], ["ongoing", "Ongoing"], ["upcoming", "Upcoming"], ["closed", "Closed"], ["draft", "Drafts"], ["archived", "Archived"],
] as const;

export default async function ExamsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase } = await requireTeacher();
  const { data } = await supabase.from("exams").select("id, title, kind, mode, subject, topic, status, window_start, window_end, duration_minutes, created_at").order("created_at", { ascending: false }).limit(500);
  const tab = sp.state ?? "all";
  const q = (sp.q ?? "").trim().toLowerCase();

  const all = (data ?? []).map((e) => ({ ...e, state: e.status === "published" ? examState(e) : e.status }));
  const rows = all.filter((e) => {
    if (q && !`${e.title} ${e.subject ?? ""} ${e.topic ?? ""}`.toLowerCase().includes(q)) return false;
    if (tab === "all") return e.status !== "archived";
    if (tab === "ongoing") return e.state === "open";
    if (tab === "upcoming") return e.state === "upcoming";
    if (tab === "closed") return e.state === "closed";
    return e.status === tab;
  });
  const summaries = await targetSummaries(supabase, "exam_id", rows.map((r) => r.id));

  return (
    <>
      <PageHeader title="Quiz & Exams" actions={<Link href="/teacher/exams/new" className="btn btn-primary"><Plus size={16} /> Create exam</Link>} />
      <Flash ok={sp.ok} err={sp.err} />
      <div className="mb-3 flex flex-wrap gap-2">
        {TABS.map(([k, label]) => <Link key={k} href={`/teacher/exams?state=${k}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`} className={`btn btn-sm ${tab === k ? "btn-primary" : ""}`}>{label}</Link>)}
      </div>
      <form className="mb-4" role="search"><input type="hidden" name="state" value={tab} /><input name="q" defaultValue={sp.q} className="input max-w-xs" placeholder="Find an old exam by title, subject or topic" aria-label="Search exams" /></form>

      {rows.length === 0 ? <Empty title="No exams here" hint={all.length ? "Try another tab or search." : "Create a quiz or exam, add questions, then assign it to a group."} action={<Link href="/teacher/exams/new" className="btn btn-primary">Create exam</Link>} /> : (
        <ul className="card-flat divide-y divide-line">
          {rows.map((e) => (
            <li key={e.id}>
              <Link href={e.status === "draft" ? `/teacher/exams/${e.id}` : `/teacher/exams/${e.id}/results`} className="flex items-center gap-3 px-4 py-3 hover:bg-sunken">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2"><span className="truncate font-medium">{e.title}</span><span className="badge">{e.kind}</span></div>
                  <div className="truncate text-sm text-muted">
                    {[e.subject, e.topic].filter(Boolean).join(" · ") || "No subject"} · {summaries[e.id]}
                    {e.window_start ? ` · ${fmtDateTime(e.window_start)} to ${fmtDateTime(e.window_end)}` : e.mode === "individual" ? " · self-paced" : ""}
                  </div>
                </div>
                <StatusBadge status={e.state} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
