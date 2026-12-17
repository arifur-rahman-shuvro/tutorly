import { requireStudent } from "@/lib/auth";
import { Empty, PageHeader } from "@/components/ui";
import { fmtDate } from "@/lib/time";

export const metadata = { title: "Syllabus" };

export default async function StudentSyllabus() {
  const { supabase, user } = await requireStudent();
  const { data: mem } = await supabase.from("group_members").select("group_id, groups(id, name, course_id)").eq("student_id", user.id).is("left_at", null);
  const batches = ((mem ?? []) as any[]).map((m) => m.groups).filter((g) => g?.course_id);
  if (batches.length === 0) return <><PageHeader title="Syllabus" /><Empty title="No syllabus yet" hint="Your teacher will link a course to your batch." /></>;

  const courseIds = [...new Set(batches.map((b) => b.course_id))];
  const [{ data: courses }, { data: chapters }, { data: prog }] = await Promise.all([
    supabase.from("courses").select("id, name").in("id", courseIds),
    supabase.from("chapters").select("id, course_id, title, position, topics(id, title, position)").in("course_id", courseIds).order("position"),
    supabase.from("topic_progress").select("group_id, topic_id, covered_on").in("group_id", batches.map((b) => b.id)),
  ]);
  const cname = new Map((courses ?? []).map((c) => [c.id, c.name]));

  return (
    <>
      <PageHeader title="Syllabus" subtitle="What your batch has covered so far." />
      <div className="space-y-8">
        {batches.map((b) => {
          const chs = ((chapters ?? []) as any[]).filter((c) => c.course_id === b.course_id);
          const covered = new Map(((prog ?? []) as any[]).filter((p) => p.group_id === b.id).map((p) => [p.topic_id, p.covered_on]));
          const total = chs.reduce((n, c) => n + c.topics.length, 0);
          const done = chs.reduce((n, c) => n + c.topics.filter((t: any) => covered.has(t.id)).length, 0);
          const pct = total ? Math.round((done / total) * 100) : 0;
          return (
            <section key={b.id}>
              <h2 className="font-serif text-lg font-semibold">{cname.get(b.course_id) ?? "Course"} <span className="text-sm font-normal text-muted">· {b.name}</span></h2>
              <div className="my-2 flex items-center gap-3">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><div className="h-full bg-[rgb(var(--brand))]" style={{ width: `${pct}%` }} /></div>
                <span className="text-sm text-muted">{done}/{total} · {pct}%</span>
              </div>
              <div className="space-y-3">
                {chs.map((ch) => (
                  <div key={ch.id} className="card-flat">
                    <div className="border-b border-line px-4 py-2 font-medium">{ch.title}</div>
                    <ul className="divide-y divide-line">
                      {[...ch.topics].sort((a: any, c: any) => a.position - c.position).map((t: any) => (
                        <li key={t.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                          <span aria-hidden className={covered.has(t.id) ? "text-[rgb(var(--brand))]" : "text-muted"}>{covered.has(t.id) ? "✓" : "○"}</span>
                          <span className={`min-w-0 flex-1 ${covered.has(t.id) ? "" : "text-muted"}`}>{t.title}</span>
                          <span className="sr-only">{covered.has(t.id) ? "covered" : "not covered yet"}</span>
                          {covered.has(t.id) ? <span className="shrink-0 text-xs text-muted">{fmtDate(covered.get(t.id))}</span> : null}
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
