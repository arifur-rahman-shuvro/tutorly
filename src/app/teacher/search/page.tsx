import Link from "next/link";
import { Search as SearchIcon } from "lucide-react";
import { requireTeacher } from "@/lib/auth";
import { Empty, PageHeader, Section } from "@/components/ui";
import type { Search } from "@/lib/utils";

export const metadata = { title: "Search" };

// Strip characters that have meaning in PostgREST filter syntax or LIKE patterns.
const clean = (s: string) => s.replace(/[%_,()*\\"']/g, " ").trim().slice(0, 60);

export default async function SearchPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const q = clean(sp.q ?? "");
  const { supabase } = await requireTeacher();

  let data: any = null;
  if (q.length >= 2) {
    const like = `%${q}%`;
    const [students, groups, notes, exams, notices] = await Promise.all([
      supabase.from("profiles").select("id, full_name, student_code, status").eq("role", "student").or(`full_name.ilike.${like},student_code.ilike.${like},phone.ilike.${like}`).limit(8),
      supabase.from("groups").select("id, name").ilike("name", like).limit(8),
      supabase.from("resources").select("id, title, subject, topic").or(`title.ilike.${like},subject.ilike.${like},topic.ilike.${like}`).limit(8),
      supabase.from("exams").select("id, title, subject, status").or(`title.ilike.${like},subject.ilike.${like},topic.ilike.${like}`).limit(8),
      supabase.from("notices").select("id, title").or(`title.ilike.${like},body.ilike.${like}`).limit(8),
    ]);
    data = { students: students.data ?? [], groups: groups.data ?? [], notes: notes.data ?? [], exams: exams.data ?? [], notices: notices.data ?? [] };
  }
  const total = data ? Object.values<any[]>(data).reduce((n, l) => n + l.length, 0) : 0;
  const block = (title: string, items: { key: string; href: string; label: string; sub?: string }[]) =>
    items.length ? (
      <Section title={title}>
        <ul className="card-flat divide-y divide-line">
          {items.map((i) => <li key={i.key}><Link href={i.href} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-sunken"><span className="truncate font-medium">{i.label}</span>{i.sub ? <span className="shrink-0 text-xs text-muted">{i.sub}</span> : null}</Link></li>)}
        </ul>
      </Section>
    ) : null;

  return (
    <>
      <PageHeader title="Search" />
      <form className="mb-5" role="search"><div className="relative max-w-xl"><SearchIcon size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden /><input name="q" defaultValue={sp.q} className="input pl-9" placeholder="Students, groups, notes, exams, notices" aria-label="Search" autoFocus /></div></form>
      {!data ? <Empty title="Type at least 2 letters" hint="Search finds students (by name, ID or phone), groups, notes, exams and notices." /> : total === 0 ? <Empty title={`Nothing found for “${q}”`} /> : (
        <>
          {block("Students", data.students.map((s: any) => ({ key: s.id, href: `/teacher/students/${s.id}`, label: s.full_name, sub: `${s.student_code ?? ""}${s.status !== "active" ? " · " + s.status : ""}` })))}
          {block("Groups", data.groups.map((g: any) => ({ key: g.id, href: `/teacher/groups/${g.id}`, label: g.name })))}
          {block("Notes", data.notes.map((r: any) => ({ key: r.id, href: `/teacher/library/${r.id}`, label: r.title, sub: [r.subject, r.topic].filter(Boolean).join(" · ") })))}
          {block("Exams", data.exams.map((e: any) => ({ key: e.id, href: e.status === "draft" ? `/teacher/exams/${e.id}` : `/teacher/exams/${e.id}/results`, label: e.title, sub: e.status })))}
          {block("Notices", data.notices.map((n: any) => ({ key: n.id, href: `/teacher/notices/${n.id}`, label: n.title })))}
        </>
      )}
    </>
  );
}
