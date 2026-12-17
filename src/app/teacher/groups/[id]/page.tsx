import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeacher } from "@/lib/auth";
import { Avatar, Empty, Field, Flash, PageHeader, Section, StatusBadge } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/client";
import { fmtDate, fmtDateTime } from "@/lib/time";
import type { PageProps } from "@/lib/utils";
import { toggleTopic } from "../../curriculum/actions";
import { assignBatchFees, setDefaultFee } from "../../fees/actions";
import { addSchedule, generateSessions, removeSchedule } from "../../sessions/actions";
import { addMembers, deleteGroup, removeMember, toggleArchive, transferMember, updateGroup } from "../actions";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const EVENT: Record<string, string> = { joined: "joined", left: "left", transferred_in: "transferred in", transferred_out: "transferred out" };

export const metadata = { title: "Batch" };

export default async function GroupPage({ params, searchParams }: PageProps<{ id: string }>) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireTeacher();

  const { data: g } = await supabase.from("groups").select("*").eq("id", id).maybeSingle();
  if (!g) notFound();

  const [{ data: members }, { data: everyone }, { data: asg }, { count: lectures }, { data: history }, { data: otherBatches }, { data: courses }, { data: schedules }] = await Promise.all([
    supabase.from("group_members").select("student_id, joined_at, profiles(full_name, student_code, status)").eq("group_id", id).is("left_at", null),
    supabase.from("profiles").select("id, full_name, student_code").eq("role", "student").eq("status", "active").order("full_name"),
    supabase.from("assignments").select("exam_id, exams(id, title, status, mode, window_start, window_end)").eq("group_id", id).not("exam_id", "is", null),
    supabase.from("lecture_sessions").select("id", { count: "exact", head: true }).eq("group_id", id),
    supabase.from("batch_enrollments").select("id, event, at, student_id, profiles(full_name, student_code)").eq("group_id", id).order("at", { ascending: false }).limit(60),
    supabase.from("groups").select("id, name").is("archived_at", null).neq("id", id).order("name"),
    supabase.from("courses").select("id, name").order("name"),
    supabase.from("class_schedules").select("id, weekday, start_time, duration_min").eq("group_id", id).order("weekday").order("start_time"),
  ]);
  const [{ data: syl }, { data: prog }] = g.course_id
    ? await Promise.all([
        supabase.from("chapters").select("id, title, position, topics(id, title, position)").eq("course_id", g.course_id).order("position"),
        supabase.from("topic_progress").select("topic_id, covered_on").eq("group_id", id),
      ])
    : [{ data: [] as any[] }, { data: [] as any[] }];
  const covered = new Map(((prog ?? []) as any[]).map((p) => [p.topic_id, p.covered_on]));
  const totalTopics = ((syl ?? []) as any[]).reduce((n, c) => n + c.topics.length, 0);
  const doneTopics = ((syl ?? []) as any[]).reduce((n, c) => n + c.topics.filter((t: any) => covered.has(t.id)).length, 0);

  const current = ((members ?? []) as any[]).filter((m) => m.profiles?.status === "active").sort((a, b) => a.profiles.full_name.localeCompare(b.profiles.full_name));
  const memberIds = new Set(current.map((m) => m.student_id));
  const candidates = (everyone ?? []).filter((s) => !memberIds.has(s.id));
  const exams = ((asg ?? []) as any[]).map((a) => a.exams).filter((e) => e && e.status !== "draft");

  return (
    <>
      <div className="mb-2"><Link href="/teacher/groups" className="link text-sm">← Batches</Link></div>
      <PageHeader title={g.name} subtitle={<span className="inline-flex items-center gap-2">{current.length} active students · {lectures ?? 0} lectures held {g.archived_at ? <StatusBadge status="archived" /> : null}{g.subject ? ` · ${g.subject}` : ""}{g.schedule_note ? ` · ${g.schedule_note}` : ""}</span>}
        actions={<Link href={`/teacher/calendar?group=${id}`} className="btn">Lecture calendar</Link>} />
      <Flash ok={sp.ok} err={sp.err} />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <Section title="Members">
            {current.length === 0 ? <Empty title="No students in this batch" hint="Add students from the panel on the right." /> : (
              <ul className="card-flat divide-y divide-line">
                {current.map((m) => (
                  <li key={m.student_id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                    <Avatar name={m.profiles.full_name} />
                    <Link href={`/teacher/students/${m.student_id}`} className="min-w-0 flex-1 hover:underline">
                      <div className="truncate font-medium">{m.profiles.full_name}</div>
                      <div className="text-xs text-muted">{m.profiles.student_code}</div>
                    </Link>
                    {(otherBatches ?? []).length > 0 && !g.archived_at && (
                      <form action={transferMember} className="flex items-center gap-1">
                        <input type="hidden" name="id" value={id} /><input type="hidden" name="student" value={m.student_id} />
                        <select name="to" className="input h-9 w-28 py-0 text-xs sm:w-36" aria-label={`Move ${m.profiles.full_name} to`} defaultValue="">
                          <option value="" disabled>Move to…</option>
                          {(otherBatches ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                        </select>
                        <button className="btn btn-sm">Move</button>
                      </form>
                    )}
                    <form action={removeMember}><input type="hidden" name="id" value={id} /><input type="hidden" name="student" value={m.student_id} /><ConfirmButton message={`Remove ${m.profiles.full_name} from this batch?`} className="btn-ghost">Remove</ConfirmButton></form>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Weekly classes">
            <div className="card space-y-3">
              {(schedules ?? []).length === 0 ? <p className="text-sm text-muted">No weekly schedule yet.</p> : (
                <ul className="divide-y divide-line text-sm">
                  {(schedules ?? []).map((sc) => (
                    <li key={sc.id} className="flex items-center justify-between gap-3 py-2">
                      <span><b>{DAYS[sc.weekday]}</b> {sc.start_time.slice(0, 5)} · {sc.duration_min} min</span>
                      <form action={removeSchedule}><input type="hidden" name="group" value={id} /><input type="hidden" name="id" value={sc.id} /><button className="btn btn-ghost btn-sm">Remove</button></form>
                    </li>
                  ))}
                </ul>
              )}
              <form action={addSchedule} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="group" value={id} />
                <Field label="Day"><select name="weekday" className="input" defaultValue="6">{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></Field>
                <Field label="Time"><input type="time" name="start_time" className="input" required defaultValue="17:00" /></Field>
                <Field label="Minutes"><input type="number" name="duration_min" className="input w-24" min={5} max={600} defaultValue={60} /></Field>
                <button className="btn">Add</button>
              </form>
              {(schedules ?? []).length > 0 && !g.archived_at && (
                <form action={generateSessions} className="border-t border-line pt-3">
                  <input type="hidden" name="group" value={id} />
                  <button className="btn btn-primary btn-sm">Create the next 4 weeks of classes</button>
                  <p className="mt-1 text-xs text-muted">Adds upcoming classes to the calendar. Existing days are skipped, so it is safe to press again.</p>
                </form>
              )}
            </div>
          </Section>

          <Section title="Monthly fee">
            <div className="card space-y-3">
              <form action={setDefaultFee} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="group" value={id} />
                <Field label="Default monthly fee (৳)"><input name="default_fee" type="number" min={0} step="0.01" defaultValue={g.default_fee ?? ""} className="input w-40" /></Field>
                <button className="btn">Save</button>
              </form>
              {g.default_fee != null && !g.archived_at && (
                <form action={assignBatchFees} className="flex flex-wrap items-end gap-2 border-t border-line pt-3">
                  <input type="hidden" name="group" value={id} />
                  <Field label="Start charging from"><input name="month" type="month" required defaultValue={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }).slice(0, 7)} className="input" /></Field>
                  <button className="btn btn-primary">Give this fee to all members</button>
                  <p className="w-full text-xs text-muted">Students who already have a fee are not changed. Set discounts per student in Fees.</p>
                </form>
              )}
            </div>
          </Section>

          <div id="syllabus" />
          <Section title={g.course_id ? `Syllabus coverage · ${doneTopics}/${totalTopics} topics` : "Syllabus coverage"}>
            {!g.course_id ? <Empty title="No course linked" hint="Choose a course in Edit batch to track what you have covered." /> : (syl ?? []).length === 0 ? <Empty title="This course has no chapters yet" /> : (
              <div className="space-y-3">
                <div className="h-2 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuenow={totalTopics ? Math.round((doneTopics / totalTopics) * 100) : 0} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full bg-[rgb(var(--brand))]" style={{ width: `${totalTopics ? (doneTopics / totalTopics) * 100 : 0}%` }} />
                </div>
                {((syl ?? []) as any[]).map((ch) => (
                  <div key={ch.id} className="card-flat">
                    <div className="border-b border-line px-4 py-2 font-medium">{ch.title}</div>
                    <ul className="divide-y divide-line">
                      {[...ch.topics].sort((a: any, b: any) => a.position - b.position).map((t: any) => {
                        const on = covered.has(t.id);
                        return (
                          <li key={t.id}>
                            <form action={toggleTopic} className="flex min-h-[44px] items-center gap-3 px-4">
                              <input type="hidden" name="group" value={id} /><input type="hidden" name="topic" value={t.id} /><input type="hidden" name="covered" value={on ? "0" : "1"} />
                              <button className={`flex h-6 w-6 shrink-0 items-center justify-center rounded border text-sm ${on ? "border-transparent bg-[rgb(var(--brand))] text-white" : "border-line"}`} aria-label={on ? `Mark ${t.title} not covered` : `Mark ${t.title} covered`} aria-pressed={on}>{on ? "✓" : ""}</button>
                              <span className={`min-w-0 flex-1 text-sm ${on ? "text-muted line-through" : ""}`}>{t.title}</span>
                              {on ? <span className="shrink-0 text-xs text-muted">{fmtDate(covered.get(t.id))}</span> : null}
                            </form>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section title="Enrollment history">
            {(history ?? []).length === 0 ? <Empty title="No enrollment events yet" /> : (
              <ul className="card-flat divide-y divide-line text-sm">
                {((history ?? []) as any[]).map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-3 px-4 py-2">
                    <span className="min-w-0 truncate"><b>{h.profiles?.full_name ?? "Student"}</b> <span className="text-muted">{EVENT[h.event] ?? h.event}</span></span>
                    <span className="shrink-0 text-xs text-muted">{fmtDateTime(h.at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Exams and leaderboards">
            {exams.length === 0 ? <Empty title="No exams assigned to this batch yet" /> : (
              <ul className="card-flat divide-y divide-line">
                {exams.map((e) => (
                  <li key={e.id}><Link href={`/teacher/exams/${e.id}/results`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-sunken">
                    <div className="min-w-0"><div className="truncate font-medium">{e.title}</div><div className="text-sm text-muted">{e.window_end ? `closes ${fmtDateTime(e.window_end)}` : "self-paced"}</div></div>
                    <span className="link shrink-0 text-sm">Leaderboard</span>
                  </Link></li>
                ))}
              </ul>
            )}
          </Section>
        </div>

        <div className="space-y-4">
          <form action={addMembers} className="card space-y-3">
            <h2 className="text-lg font-semibold">Add students</h2>
            <input type="hidden" name="id" value={id} />
            {candidates.length === 0 ? <p className="text-sm text-muted">Every active student is already here.</p> : (
              <>
                <div className="max-h-64 space-y-0.5 overflow-auto rounded-lg border border-line p-1">
                  {candidates.map((s) => (
                    <label key={s.id} className="flex min-h-[38px] cursor-pointer items-center gap-2 rounded px-2 text-sm hover:bg-sunken">
                      <input type="checkbox" name="students" value={s.id} className="h-4 w-4 accent-[rgb(var(--brand))]" />
                      <span>{s.full_name}</span><span className="ml-auto text-xs text-muted">{s.student_code}</span>
                    </label>
                  ))}
                </div>
                <SubmitButton>Add selected</SubmitButton>
              </>
            )}
          </form>

          <form action={updateGroup} className="card space-y-3">
            <h2 className="text-lg font-semibold">Edit batch</h2>
            <input type="hidden" name="id" value={id} />
            <Field label="Name"><input name="name" defaultValue={g.name} className="input" required maxLength={80} /></Field>
            <Field label="Description"><input name="description" defaultValue={g.description ?? ""} className="input" maxLength={300} /></Field>
            <Field label="Subject"><input name="subject" defaultValue={g.subject ?? ""} className="input" maxLength={80} /></Field>
            <Field label="Course" hint="Link a course to track syllabus coverage.">
              <select name="course_id" defaultValue={g.course_id ?? ""} className="input">
                <option value="">None</option>
                {(courses ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Schedule" hint="e.g. Sat, Mon, Wed 5:00 PM"><input name="schedule_note" defaultValue={g.schedule_note ?? ""} className="input" maxLength={200} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Starts"><input type="date" name="starts_on" defaultValue={g.starts_on ?? ""} className="input" /></Field>
              <Field label="Ends"><input type="date" name="ends_on" defaultValue={g.ends_on ?? ""} className="input" /></Field>
            </div>
            <SubmitButton>Save</SubmitButton>
          </form>

          <div className="card space-y-3">
            <h2 className="text-lg font-semibold">Archive or delete</h2>
            <form action={toggleArchive} className="space-y-2">
              <input type="hidden" name="id" value={id} /><input type="hidden" name="archive" value={g.archived_at ? "0" : "1"} />
              <p className="text-sm text-muted">{g.archived_at ? "Restore this batch so it appears in pickers again." : "Archiving hides the batch from pickers but keeps every exam, result and lecture record."}</p>
              <button className="btn btn-sm">{g.archived_at ? "Restore batch" : "Archive batch"}</button>
            </form>
            <form action={deleteGroup} className="space-y-2 border-t border-line pt-3">
              <input type="hidden" name="id" value={id} />
              <p className="text-sm text-muted">Delete is only possible only for a batch that never had students or content.</p>
              <ConfirmButton message="Delete this batch permanently?">Delete batch</ConfirmButton>
            </form>
          </div>
        </div>
      </div>
    </>
  );
}
