import Link from "next/link";
import { ExternalLink, FileText, Film, Plus, File as FileIcon, FileType } from "lucide-react";
import { requireTeacher } from "@/lib/auth";
import { Empty, Flash, PageHeader } from "@/components/ui";
import { targetSummaries } from "@/lib/data";
import type { Search } from "@/lib/utils";

export const metadata = { title: "Notes & Library" };

const ICON = { pdf: FileText, document: FileType, video: Film, other: FileIcon } as const;

export default async function LibraryPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase } = await requireTeacher();
  const { data } = await supabase.from("resources").select("*").order("created_at", { ascending: false }).limit(500);
  const all = data ?? [];
  const q = (sp.q ?? "").trim().toLowerCase();
  const rows = all.filter((r) => (!sp.subject || r.subject === sp.subject) && (!sp.kind || r.kind === sp.kind)
    && (!q || `${r.title} ${r.subject ?? ""} ${r.topic ?? ""} ${r.description ?? ""}`.toLowerCase().includes(q)));
  const subjects = [...new Set(all.map((r) => r.subject).filter(Boolean))] as string[];
  const summaries = await targetSummaries(supabase, "resource_id", rows.map((r) => r.id));

  return (
    <>
      <PageHeader title="Notes & Library" subtitle="Files live in your Google Drive. Tutorly stores only the link and who can see it."
        actions={<Link href="/teacher/library/new" className="btn btn-primary"><Plus size={16} /> Add resource</Link>} />
      <Flash ok={sp.ok} err={sp.err} />

      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <input name="q" defaultValue={sp.q} className="input max-w-xs" placeholder="Search title, subject, topic" aria-label="Search resources" />
        <select name="subject" defaultValue={sp.subject ?? ""} className="input max-w-[11rem]" aria-label="Subject"><option value="">All subjects</option>{subjects.map((s) => <option key={s}>{s}</option>)}</select>
        <select name="kind" defaultValue={sp.kind ?? ""} className="input max-w-[10rem]" aria-label="Type"><option value="">All types</option><option value="pdf">PDF</option><option value="document">Document</option><option value="video">Video</option><option value="other">Other</option></select>
        <button className="btn">Filter</button>
      </form>

      {rows.length === 0 ? (
        <Empty title={all.length ? "Nothing matches" : "No resources yet"} hint={all.length ? "Try a different search." : "Upload a file to Google Drive, copy its share link, and add it here."}
          action={<Link href="/teacher/library/new" className="btn btn-primary">Add resource</Link>} />
      ) : (
        <ul className="card-flat divide-y divide-line">
          {rows.map((r) => {
            const Icon = ICON[r.kind as keyof typeof ICON] ?? FileIcon;
            return (
              <li key={r.id} className="flex items-center gap-3 px-4 py-3">
                <Icon size={20} className="shrink-0 text-brand" aria-hidden />
                <Link href={`/teacher/library/${r.id}`} className="min-w-0 flex-1 hover:underline">
                  <div className="truncate font-medium">{r.title}</div>
                  <div className="truncate text-sm text-muted">{[r.subject, r.topic].filter(Boolean).join(" · ") || "No subject"} · {summaries[r.id]}</div>
                </Link>
                <a href={r.drive_url} target="_blank" rel="noopener noreferrer" className="btn btn-sm" aria-label={`Open ${r.title} in Drive`}><ExternalLink size={14} /> Open</a>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
