import { requireStudent } from "@/lib/auth";
import { Check, Circle } from "lucide-react";
import { Empty, PageHeader, Ring } from "@/components/ui";
import { fmtDate } from "@/lib/time";
import { Flash } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { saveTopicNote } from "../learning/actions";
import type { Search } from "@/lib/utils";

export const metadata = { title: "Syllabus" };

export default async function StudentSyllabus({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase, user } = await requireStudent();
  const { data: mem } = await supabase.from("group_members").select("group_id, groups(id, name, course_id)").eq("student_id", user.id).is("left_at", null);
  const batches = ((mem ?? []) as any[]).map((m) => m.groups).filter(Boolean);
  if (batches.length === 0) return <><PageHeader title="Syllabus" /><Empty title="No syllabus yet" hint="Your teacher will link courses to your batch." /></>;

  const [{ data: batchCourseRows }, { data: courses }, { data: prog }] = await Promise.all([
    supabase.from("batch_courses").select("group_id, course_id").in("group_id", batches.map((b) => b.id)),
    supabase.from("courses").select("id, name, subject"),
    supabase.from("topic_progress").select("group_id, topic_id, covered_on").in("group_id", batches.map((b) => b.id)),
  ]);
  const courseIdsByBatch = new Map<string, string[]>();
  for (const row of batchCourseRows ?? []) courseIdsByBatch.set(row.group_id, [...(courseIdsByBatch.get(row.group_id) ?? []), row.course_id]);
  for (const batch of batches) if (!courseIdsByBatch.get(batch.id)?.length && batch.course_id) courseIdsByBatch.set(batch.id, [batch.course_id]);
  const courseIds = [...new Set([...courseIdsByBatch.values()].flat())];
  const { data: chapters } = courseIds.length
    ? await supabase.from("chapters").select("id, course_id, title, position, topics(id, title, position)").in("course_id", courseIds).order("position")
    : { data: [] as any[] };
  const { data: myNotes } = await supabase.from("student_topic_notes").select("topic_id, note, needs_revision").eq("student_id", user.id);
  const noteOf = new Map((myNotes ?? []).map((n) => [n.topic_id, n]));
  const cname = new Map((courses ?? []).map((c) => [c.id, c]));

  return (
    <>
      <PageHeader title="Syllabus" subtitle="What your batch has covered. Tap a topic to add a private note or mark it for revision." />
      <Flash ok={sp.ok} err={sp.err} />
      <div className="space-y-8">
        {batches.map((b) => {
          const batchCourseIds = courseIdsByBatch.get(b.id) ?? [];
          const chs = ((chapters ?? []) as any[]).filter((c) => batchCourseIds.includes(c.course_id));
          const covered = new Map(((prog ?? []) as any[]).filter((p) => p.group_id === b.id).map((p) => [p.topic_id, p.covered_on]));
          const total = chs.reduce((n, c) => n + c.topics.length, 0);
          const done = chs.reduce((n, c) => n + c.topics.filter((t: any) => covered.has(t.id)).length, 0);
          const pct = total ? Math.round((done / total) * 100) : 0;
          return (
            <section key={b.id}>
              <div className="glass mb-3 flex items-center gap-4 rounded-3xl p-4 sm:p-5">
                <Ring value={pct} label="Syllabus covered" />
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold">{batchCourseIds.map((courseId) => cname.get(courseId)?.name ?? "Course").join(" · ") || "No course linked"}</h2>
                  <p className="text-sm text-muted">{batchCourseIds.map((courseId) => cname.get(courseId)?.subject).filter(Boolean).join(" · ") || "Subjects not specified"} · {b.name} · {done} of {total} topics covered</p>
                </div>
              </div>
              <div className="space-y-3">
                {chs.map((ch) => (
                  <div key={ch.id} className="card-flat">
                    <div className="border-b border-line bg-sunken/60 px-4 py-2.5 text-sm font-semibold">{cname.get(ch.course_id)?.name ?? "Course"} · {ch.title}</div>
                    <ul className="divide-y divide-line">
                      {[...ch.topics].sort((a: any, c: any) => a.position - c.position).map((t: any) => (
                        <li key={t.id} className="text-sm">
                          <details>
                            <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-3 px-4 py-2">
                              <span aria-hidden className={covered.has(t.id) ? "grid h-6 w-6 place-items-center rounded-full bg-brand text-brand-ink" : "grid h-6 w-6 place-items-center rounded-full border border-line text-transparent"}>{covered.has(t.id) ? <Check size={14} strokeWidth={3} /> : <Circle size={1} />}</span>
                              <span className={`min-w-0 flex-1 ${covered.has(t.id) ? "" : "text-muted"}`}>{t.title}</span>
                              <span className="sr-only">{covered.has(t.id) ? "covered" : "not covered yet"}</span>
                              {noteOf.get(t.id)?.needs_revision ? <span className="badge badge-warn shrink-0">Revise</span> : noteOf.get(t.id)?.note ? <span className="badge shrink-0">Note</span> : null}
                              {covered.has(t.id) ? <span className="shrink-0 text-xs text-muted">{fmtDate(covered.get(t.id))}</span> : null}
                            </summary>
                            <form action={saveTopicNote} className="space-y-2 border-t border-line bg-sunken px-4 py-3">
                              <input type="hidden" name="topic" value={t.id} /><input type="hidden" name="back" value="/student/syllabus" />
                              <textarea name="note" rows={2} maxLength={2000} defaultValue={noteOf.get(t.id)?.note ?? ""} className="input" placeholder="My private note" aria-label={`Note for ${t.title}`} />
                              <label className="flex min-h-[36px] items-center gap-2"><input type="checkbox" name="needs_revision" defaultChecked={noteOf.get(t.id)?.needs_revision ?? false} className="h-4 w-4 accent-[rgb(var(--brand))]" /> Need to revise</label>
                              <SubmitButton>Save</SubmitButton>
                            </form>
                          </details>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
