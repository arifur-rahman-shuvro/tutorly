import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeacher } from "@/lib/auth";
import { Avatar, Empty, Field, Flash, PageHeader, Section, StatusBadge } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { fmtDate } from "@/lib/time";
import type { PageProps } from "@/lib/utils";
import { saveAttendance, saveSessionDetails } from "../actions";

export const metadata = { title: "Class session" };

const OPTIONS = [["present", "P", "Present"], ["late", "L", "Late"], ["absent", "A", "Absent"], ["excused", "E", "Excused"]] as const;

export default async function SessionPage({ params, searchParams }: PageProps<{ id: string }>) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireTeacher();
  const { data: s } = await supabase.from("lecture_sessions").select("*, groups(id, name, course_id)").eq("id", id).maybeSingle();
  if (!s) notFound();
  const g: any = s.groups;

  const [{ data: members }, { data: marks }, { data: picked }, { data: summary }, { data: chapters }] = await Promise.all([
    supabase.from("group_members").select("student_id, profiles(full_name, student_code, status)").eq("group_id", s.group_id).is("left_at", null),
    supabase.from("attendance").select("student_id, status, note").eq("session_id", id),
    supabase.from("session_topics").select("topic_id").eq("session_id", id),
    supabase.from("session_summaries").select("body, published").eq("session_id", id).maybeSingle(),
    g?.course_id ? supabase.from("chapters").select("id, title, position, topics(id, title, position)").eq("course_id", g.course_id).order("position") : Promise.resolve({ data: [] as any[] }),
  ]);
  const roster = ((members ?? []) as any[]).filter((m) => m.profiles?.status === "active").sort((a, b) => a.profiles.full_name.localeCompare(b.profiles.full_name));
  const mark = new Map((marks ?? []).map((m) => [m.student_id, m]));
  const pickedSet = new Set((picked ?? []).map((p) => p.topic_id));
  const counts = { present: 0, late: 0, absent: 0, excused: 0 } as Record<string, number>;
  for (const m of marks ?? []) counts[m.status]++;
  const canMark = s.status === "held" || s.status === "makeup";

  return (
    <>
      <div className="mb-2"><Link href={`/teacher/calendar?group=${s.group_id}&month=${s.lecture_date.slice(0, 7)}&date=${s.lecture_date}`} className="link text-sm">← Calendar</Link></div>
      <PageHeader title={`${g?.name ?? "Batch"} · ${fmtDate(s.lecture_date + "T00:00:00+06:00")}`}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><StatusBadge status={s.status} />{s.start_time ? s.start_time.slice(0, 5) : ""}{s.duration_min ? ` · ${s.duration_min} min` : ""}{s.topic ? ` · ${s.topic}` : ""}</span>} />
      <Flash ok={sp.ok} err={sp.err} />

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Section title={`Attendance · ${counts.present + counts.late}/${roster.length} came`}>
          {!canMark ? <Empty title="Attendance is taken for held classes" hint="Change the status to Held in the calendar once the class happens." /> : roster.length === 0 ? <Empty title="No active students in this batch" /> : (
            <form action={saveAttendance} className="space-y-3">
              <input type="hidden" name="session" value={id} />
              <ul className="card-flat divide-y divide-line">
                {roster.map((m) => {
                  const cur = mark.get(m.student_id)?.status ?? "present";
                  return (
                    <li key={m.student_id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                      <Avatar name={m.profiles.full_name} />
                      <div className="min-w-0 flex-1"><div className="truncate font-medium">{m.profiles.full_name}</div><div className="text-xs text-muted">{m.profiles.student_code}{mark.has(m.student_id) ? "" : " · not marked yet"}</div></div>
                      <div role="radiogroup" aria-label={`Attendance for ${m.profiles.full_name}`} className="flex gap-1">
                        {OPTIONS.map(([v, short, label]) => (
                          <label key={v} className="cursor-pointer">
                            <input type="radio" name={`st_${m.student_id}`} value={v} defaultChecked={cur === v} className="peer sr-only" aria-label={label} />
                            <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-line text-sm font-semibold peer-checked:border-transparent peer-checked:bg-[rgb(var(--brand))] peer-checked:text-white peer-focus-visible:ring-2">{short}</span>
                          </label>
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="text-xs text-muted">P present · L late · A absent · E excused. Unmarked students start as present. Changing a saved mark is recorded in the audit log.</p>
              <SubmitButton>Save attendance</SubmitButton>
            </form>
          )}
        </Section>

        <form action={saveSessionDetails} className="card space-y-3 self-start">
          <h2 className="text-lg font-semibold">What you taught</h2>
          <input type="hidden" name="session" value={id} />
          {((chapters ?? []) as any[]).length === 0 ? <p className="text-sm text-muted">{g?.course_id ? "The linked course has no topics yet." : "Link a course to the batch to tick topics here."}</p> : (
            <div className="max-h-72 space-y-2 overflow-auto rounded-lg border border-line p-2">
              {((chapters ?? []) as any[]).map((ch) => (
                <fieldset key={ch.id}>
                  <legend className="text-sm font-medium">{ch.title}</legend>
                  {[...ch.topics].sort((a: any, b: any) => a.position - b.position).map((t: any) => (
                    <label key={t.id} className="flex min-h-[38px] cursor-pointer items-center gap-2 pl-2 text-sm">
                      <input type="checkbox" name="topics" value={t.id} defaultChecked={pickedSet.has(t.id)} className="h-4 w-4 accent-[rgb(var(--brand))]" />{t.title}
                    </label>
                  ))}
                </fieldset>
              ))}
            </div>
          )}
          <Field label="Class summary" hint="Shown to students only after you tick Publish.">
            <textarea name="summary" rows={4} maxLength={4000} defaultValue={summary?.body ?? ""} className="input" />
          </Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="published" defaultChecked={summary?.published ?? false} className="h-4 w-4 accent-[rgb(var(--brand))]" /> Publish summary to students</label>
          <SubmitButton>Save details</SubmitButton>
        </form>
      </div>
    </>
  );
}
