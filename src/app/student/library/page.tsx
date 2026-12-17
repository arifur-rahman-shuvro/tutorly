import { Download, ExternalLink, FileText, FolderOpen } from "lucide-react";
import { requireStudent } from "@/lib/auth";
import { Empty, PageHeader } from "@/components/ui";
import { parseDriveUrl } from "@/lib/drive";
import type { Search } from "@/lib/utils";
import { timeAgo } from "@/lib/time";
import { Bookmark } from "lucide-react";
import { toggleBookmark } from "../learning/actions";

export const metadata = { title: "My Notes" };

export default async function StudentLibrary({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase, user } = await requireStudent();
  const { data } = await supabase.from("resources").select("*").order("created_at", { ascending: false }).limit(500);
  const all = data ?? [];
  const { data: bm } = await supabase.from("bookmarks").select("resource_id").eq("student_id", user.id);
  const marked = new Set((bm ?? []).map((b) => b.resource_id));
  const q = (sp.q ?? "").trim().toLowerCase();
  const rows = all.filter((r) => (!sp.subject || (r.subject ?? "Other") === sp.subject) && (!q || `${r.title} ${r.subject ?? ""} ${r.topic ?? ""}`.toLowerCase().includes(q)));
  const subjects = [...new Set(all.map((r) => r.subject ?? "Other"))];

  const bySubject = new Map<string, Map<string, typeof rows>>();
  for (const r of rows) {
    const s = r.subject ?? "Other", t = r.topic ?? "General";
    if (!bySubject.has(s)) bySubject.set(s, new Map());
    const m = bySubject.get(s)!;
    m.set(t, [...(m.get(t) ?? []), r]);
  }

  return (
    <>
      <PageHeader title="My Notes" subtitle="Notes and resources your teacher shared with you." />
      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <input name="q" defaultValue={sp.q} className="input max-w-xs" placeholder="Search notes" aria-label="Search notes" />
        <select name="subject" defaultValue={sp.subject ?? ""} className="input max-w-[11rem]" aria-label="Subject"><option value="">All subjects</option>{subjects.map((s) => <option key={s}>{s}</option>)}</select>
        <button className="btn">Search</button>
      </form>
      {rows.length === 0 ? <Empty title={all.length ? "No notes match" : "No notes yet"} hint={all.length ? "Try another search." : "When your teacher shares notes, they will appear here."} /> : (
        <div className="space-y-6">
          {[...bySubject.entries()].map(([subject, topics]) => (
            <section key={subject}>
              <h2 className="mb-2 text-lg font-semibold">{subject}</h2>
              <div className="space-y-4">
                {[...topics.entries()].map(([topic, list]) => (
                  <div key={topic}>
                    <h3 className="mb-1 font-sans text-xs font-semibold uppercase tracking-wide text-muted">{topic}</h3>
                    <ul className="card-flat divide-y divide-line">
                      {list.map((r) => {
                        const d = parseDriveUrl(r.drive_url);
                        const isFolder = d.ok && d.type === "folder";
                        return (
                          <li key={r.id} className="flex items-center gap-3 px-4 py-3">
                            {isFolder ? <FolderOpen size={20} className="shrink-0 text-brand" aria-hidden /> : <FileText size={20} className="shrink-0 text-brand" aria-hidden />}
                            <div className="min-w-0 flex-1">
                              <div className="truncate font-medium">{r.title}</div>
                              <div className="truncate text-sm text-muted">{r.description || `Added ${timeAgo(r.created_at)}`}</div>
                            </div>
                            <form action={toggleBookmark}>
                              <input type="hidden" name="resource" value={r.id} /><input type="hidden" name="on" value={marked.has(r.id) ? "0" : "1"} /><input type="hidden" name="back" value="/student/library" />
                              <button className="btn btn-ghost btn-sm" aria-pressed={marked.has(r.id)} aria-label={marked.has(r.id) ? `Remove bookmark ${r.title}` : `Bookmark ${r.title}`}><Bookmark size={16} className={marked.has(r.id) ? "fill-current text-brand" : ""} /></button>
                            </form>
                            <a href={r.drive_url} target="_blank" rel="noopener noreferrer" className="btn btn-sm"><ExternalLink size={14} /> Open</a>
                            {d.ok && d.downloadUrl ? <a href={d.downloadUrl} target="_blank" rel="noopener noreferrer" className="btn btn-sm" aria-label={`Download ${r.title}`}><Download size={14} /></a> : null}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
      <p className="mt-6 text-xs text-muted">If Google Drive says you need access, tell your teacher.</p>
    </>
  );
}
