import Link from "next/link";
import { requireTeacher } from "@/lib/auth";
import { Empty, Field, Flash, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import type { Search } from "@/lib/utils";
import { createCourse } from "./actions";

export const metadata = { title: "Curriculum" };

export default async function CurriculumPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase } = await requireTeacher();
  const [{ data: courses }, { data: chapters }] = await Promise.all([
    supabase.from("courses").select("id, name, subject, description").order("name"),
    supabase.from("chapters").select("id, course_id"),
  ]);
  const counts: Record<string, number> = {};
  for (const c of chapters ?? []) counts[c.course_id] = (counts[c.course_id] ?? 0) + 1;
  return (
    <>
      <PageHeader title="Curriculum" subtitle="Reusable courses with chapters and topics. Link a course to any number of batches." />
      <Flash ok={sp.ok} err={sp.err} />
      <form action={createCourse} className="card mb-6 grid gap-3 sm:grid-cols-[1.2fr_1fr_auto] sm:items-end">
        <Field label="New course name"><input name="name" className="input" required maxLength={120} placeholder="e.g. Class 9 Math" /></Field>
        <Field label="Subject (optional)"><input name="subject" className="input" maxLength={80} /></Field>
        <SubmitButton>Create course</SubmitButton>
      </form>
      {(courses ?? []).length === 0 ? <Empty title="No courses yet" hint="Create a course, then paste its chapters and topics in one go." /> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(courses ?? []).map((c) => (
            <Link key={c.id} href={`/teacher/curriculum/${c.id}`} className="card transition-colors hover:bg-sunken">
              <div className="font-serif text-lg font-semibold">{c.name}</div>
              {c.subject ? <div className="text-sm text-muted">{c.subject}</div> : null}
              <div className="mt-3 text-sm text-muted">{counts[c.id] ?? 0} chapter{(counts[c.id] ?? 0) === 1 ? "" : "s"}</div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
