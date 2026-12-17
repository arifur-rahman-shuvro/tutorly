import Link from "next/link";
import { requireTeacher } from "@/lib/auth";
import { Empty, Field, Flash, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { StudentsTabs } from "@/components/tabs";
import { groupsWithCounts } from "@/lib/data";
import type { Search } from "@/lib/utils";
import { createGroup } from "./actions";

export const metadata = { title: "Batches" };

export default async function GroupsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase } = await requireTeacher();
  const groups = await groupsWithCounts(supabase, true);
  const live = groups.filter((g) => !g.archived_at);
  const archived = groups.filter((g) => g.archived_at);

  return (
    <>
      <StudentsTabs active="groups" />
      <PageHeader title="Batches" subtitle="Each batch you teach. A student can be in several batches." />
      <Flash ok={sp.ok} err={sp.err} />

      <form action={createGroup} className="card mb-6 grid gap-3 sm:grid-cols-[1fr_1.5fr_auto] sm:items-end">
        <Field label="New batch name"><input name="name" className="input" required maxLength={80} placeholder="e.g. Class 9 Math, Evening" /></Field>
        <Field label="Description (optional)"><input name="description" className="input" maxLength={300} /></Field>
        <SubmitButton>Create batch</SubmitButton>
      </form>

      {live.length === 0 ? <Empty title="No batches yet" hint="Create a batch for each class you teach. You can then assign notes, exams, homework and notices to the whole batch at once." /> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {live.map((g) => (
            <Link key={g.id} href={`/teacher/groups/${g.id}`} className="card transition-colors hover:bg-sunken">
              <div className="font-serif text-lg font-semibold">{g.name}</div>
              {(g as any).subject || (g as any).schedule_note ? <p className="mt-0.5 line-clamp-2 text-sm text-muted">{[(g as any).subject, (g as any).schedule_note].filter(Boolean).join(" · ")}</p> : g.description ? <p className="mt-0.5 line-clamp-2 text-sm text-muted">{g.description}</p> : null}
              <div className="mt-3 text-sm text-muted">{g.count} active student{g.count === 1 ? "" : "s"}</div>
            </Link>
          ))}
        </div>
      )}

      {archived.length > 0 && (
        <details className="mt-8">
          <summary className="cursor-pointer text-sm font-medium text-muted">Archived batches ({archived.length})</summary>
          <ul className="card-flat mt-2 divide-y divide-line">
            {archived.map((g) => <li key={g.id}><Link href={`/teacher/groups/${g.id}`} className="block px-4 py-3 hover:bg-sunken">{g.name}</Link></li>)}
          </ul>
        </details>
      )}
    </>
  );
}
