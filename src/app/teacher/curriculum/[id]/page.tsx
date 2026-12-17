import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeacher } from "@/lib/auth";
import { Empty, Field, Flash, PageHeader, Section } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/client";
import type { PageProps } from "@/lib/utils";
import { addTopic, deleteCourse, deleteItem, importOutline, renameItem, updateCourse } from "../actions";

export const metadata = { title: "Course" };

export default async function CoursePage({ params, searchParams }: PageProps<{ id: string }>) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireTeacher();
  const { data: c } = await supabase.from("courses").select("*").eq("id", id).maybeSingle();
  if (!c) notFound();
  const [{ data: chapters }, { data: batches }] = await Promise.all([
    supabase.from("chapters").select("id, title, position, topics(id, title, position)").eq("course_id", id).order("position"),
    supabase.from("groups").select("id, name").eq("course_id", id).is("archived_at", null),
  ]);
  const list = (chapters ?? []) as any[];

  return (
    <>
      <div className="mb-2"><Link href="/teacher/curriculum" className="link text-sm">← Curriculum</Link></div>
      <PageHeader title={c.name} subtitle={`${list.length} chapters${c.subject ? ` · ${c.subject}` : ""}${(batches ?? []).length ? ` · used by ${(batches ?? []).map((b) => b.name).join(", ")}` : ""}`} />
      <Flash ok={sp.ok} err={sp.err} />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Section title="Chapters and topics">
          {list.length === 0 ? <Empty title="No chapters yet" hint="Paste an outline on the right to add many at once." /> : (
            <div className="space-y-3">
              {list.map((ch, i) => (
                <div key={ch.id} className="card-flat">
                  <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
                    <span className="text-sm text-muted">{i + 1}.</span>
                    <form action={renameItem} className="flex min-w-0 flex-1 gap-2">
                      <input type="hidden" name="course" value={id} /><input type="hidden" name="id" value={ch.id} /><input type="hidden" name="kind" value="chapter" />
                      <input name="title" defaultValue={ch.title} className="input h-9 min-w-0 flex-1 font-medium" maxLength={160} aria-label="Chapter title" />
                      <button className="btn btn-sm">Save</button>
                    </form>
                    <form action={deleteItem}><input type="hidden" name="course" value={id} /><input type="hidden" name="id" value={ch.id} /><input type="hidden" name="kind" value="chapter" /><ConfirmButton message="Delete this chapter and all its topics?" className="btn-ghost">Delete</ConfirmButton></form>
                  </div>
                  <ul className="divide-y divide-line">
                    {[...ch.topics].sort((a: any, b: any) => a.position - b.position).map((t: any) => (
                      <li key={t.id} className="flex items-center gap-2 px-4 py-1.5 pl-8">
                        <form action={renameItem} className="flex min-w-0 flex-1 gap-2">
                          <input type="hidden" name="course" value={id} /><input type="hidden" name="id" value={t.id} /><input type="hidden" name="kind" value="topic" />
                          <input name="title" defaultValue={t.title} className="input h-9 min-w-0 flex-1 text-sm" maxLength={200} aria-label="Topic title" />
                          <button className="btn btn-ghost btn-sm">Save</button>
                        </form>
                        <form action={deleteItem}><input type="hidden" name="course" value={id} /><input type="hidden" name="id" value={t.id} /><input type="hidden" name="kind" value="topic" /><ConfirmButton message="Delete this topic?" className="btn-ghost">✕</ConfirmButton></form>
                      </li>
                    ))}
                    <li className="px-4 py-2 pl-8">
                      <form action={addTopic} className="flex gap-2">
                        <input type="hidden" name="course" value={id} /><input type="hidden" name="chapter" value={ch.id} />
                        <input name="title" className="input h-9 flex-1 text-sm" placeholder="Add a topic" maxLength={200} required aria-label="New topic" />
                        <button className="btn btn-sm">Add</button>
                      </form>
                    </li>
                  </ul>
                </div>
              ))}
            </div>
          )}
        </Section>

        <div className="space-y-4">
          <form action={importOutline} className="card space-y-3">
            <h2 className="text-lg font-semibold">Paste an outline</h2>
            <input type="hidden" name="id" value={id} />
            <Field label="Chapters and topics" hint="One chapter per line. Start topic lines with a dash. Added after the existing chapters.">
              <textarea name="outline" rows={8} className="input font-mono text-sm" placeholder={"Algebra\n- Factors\n- Equations\nGeometry\n- Triangles"} required />
            </Field>
            <SubmitButton>Add to course</SubmitButton>
          </form>

          <form action={updateCourse} className="card space-y-3">
            <h2 className="text-lg font-semibold">Course details</h2>
            <input type="hidden" name="id" value={id} />
            <Field label="Name"><input name="name" defaultValue={c.name} className="input" required maxLength={120} /></Field>
            <Field label="Subject"><input name="subject" defaultValue={c.subject ?? ""} className="input" maxLength={80} /></Field>
            <Field label="Description"><input name="description" defaultValue={c.description ?? ""} className="input" maxLength={500} /></Field>
            <SubmitButton>Save</SubmitButton>
          </form>

          <form action={deleteCourse} className="card space-y-2">
            <h2 className="text-lg font-semibold">Delete course</h2>
            <input type="hidden" name="id" value={id} />
            <p className="text-sm text-muted">Only possible when no batch uses it. Removes all chapters and topics.</p>
            <ConfirmButton message="Delete this course permanently?">Delete course</ConfirmButton>
          </form>
        </div>
      </div>
    </>
  );
}
