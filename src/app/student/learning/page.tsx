import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { requireStudent } from "@/lib/auth";
import { Empty, Flash, PageHeader, Section } from "@/components/ui";
import type { Search } from "@/lib/utils";
import { toggleBookmark } from "./actions";

export const metadata = { title: "My learning" };

export default async function MyLearning({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase, user } = await requireStudent();
  const [{ data: marks }, { data: notes }] = await Promise.all([
    supabase.from("bookmarks").select("resource_id, created_at, resources(id, title, subject, topic, drive_url)").eq("student_id", user.id).order("created_at", { ascending: false }).limit(200),
    supabase.from("student_topic_notes").select("topic_id, note, needs_revision, updated_at, topics(title, chapters(title))").eq("student_id", user.id).order("updated_at", { ascending: false }).limit(300),
  ]);
  const saved = ((marks ?? []) as any[]).filter((m) => m.resources);
  const revise = ((notes ?? []) as any[]).filter((n) => n.needs_revision);
  const withNotes = ((notes ?? []) as any[]).filter((n) => n.note);
  const empty = saved.length === 0 && revise.length === 0 && withNotes.length === 0;

  return (
    <>
      <PageHeader title="My learning" subtitle="Your private bookmarks, notes and revision list. Only you can see this." />
      <Flash ok={sp.ok} err={sp.err} />
      {empty ? <Empty title="Nothing here yet" hint="Bookmark notes in My Notes, or add a note or revision flag to a topic in Syllabus." action={<Link href="/student/syllabus" className="btn btn-primary">Open syllabus</Link>} /> : null}

      {revise.length > 0 && (
        <Section title={`To revise (${revise.length})`}>
          <ul className="card-flat divide-y divide-line text-sm">
            {revise.map((n) => (
              <li key={n.topic_id} className="px-4 py-2.5"><div className="font-medium">{n.topics?.title}</div><div className="text-xs text-muted">{n.topics?.chapters?.title}</div>{n.note ? <p className="mt-1 whitespace-pre-wrap text-muted">{n.note}</p> : null}</li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-muted">Untick “Need to revise” on the topic in Syllabus when you are done.</p>
        </Section>
      )}

      {saved.length > 0 && (
        <Section title={`Bookmarked notes (${saved.length})`}>
          <ul className="card-flat divide-y divide-line text-sm">
            {saved.map((m) => (
              <li key={m.resource_id} className="flex items-center gap-3 px-4 py-2.5">
                <div className="min-w-0 flex-1"><div className="truncate font-medium">{m.resources.title}</div><div className="truncate text-xs text-muted">{[m.resources.subject, m.resources.topic].filter(Boolean).join(" · ")}</div></div>
                <a href={m.resources.drive_url} target="_blank" rel="noopener noreferrer" className="btn btn-sm"><ExternalLink size={14} /> Open</a>
                <form action={toggleBookmark}><input type="hidden" name="resource" value={m.resource_id} /><input type="hidden" name="back" value="/student/learning" /><button className="btn btn-ghost btn-sm" aria-label={`Remove bookmark ${m.resources.title}`}>Remove</button></form>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {withNotes.length > 0 && (
        <Section title="My topic notes">
          <ul className="card-flat divide-y divide-line text-sm">
            {withNotes.map((n) => <li key={n.topic_id} className="px-4 py-2.5"><div className="font-medium">{n.topics?.title} <span className="text-xs font-normal text-muted">· {n.topics?.chapters?.title}</span></div><p className="mt-1 whitespace-pre-wrap text-muted">{n.note}</p></li>)}
          </ul>
        </Section>
      )}
    </>
  );
}
