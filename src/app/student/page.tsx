import { PinnedNotices } from "@/components/pinned-notices";
import { PushPrompt } from "@/components/push-settings";
import Link from "next/link";
import { ArrowRight, CalendarClock, ClipboardCheck, GraduationCap, MessageCirclePlus } from "lucide-react";
import { requireStudent, type Row } from "@/lib/auth";
import { Empty, ProgressBar, Section, Stat, StatusBadge } from "@/components/ui";
import { examState, fmtDateTime, timeAgo } from "@/lib/time";
import { fmtMarks } from "@/lib/utils";

export const metadata = { title: "Home" };

export default async function StudentHome() {
  const { supabase, profile } = await requireStudent();
  const [exams, notes, homework, subs, notices, attempts] = await Promise.all([
    supabase.from("exams").select("id, title, kind, mode, window_start, window_end, duration_minutes").order("window_end", { ascending: true, nullsFirst: false }),
    supabase.from("resources").select("id, title, subject, created_at, drive_url").order("created_at", { ascending: false }).limit(4),
    supabase.from("homework").select("id, title, deadline, allow_resubmit").order("deadline", { ascending: true, nullsFirst: false }),
    supabase.from("homework_submissions").select("homework_id"),
    supabase.from("notices").select("id, title, body, pinned, publish_at").order("pinned", { ascending: false }).order("publish_at", { ascending: false }).limit(3),
    supabase.rpc("my_attempts"),
  ]);

  const { data: mem } = await supabase.from("group_members").select("groups(id, name, course_id)").eq("student_id", profile.id).is("left_at", null);
  const batches = ((mem ?? []) as any[]).map((m) => m.groups).filter((g) => g?.course_id);
  let progress: { id: string; name: string; done: number; total: number }[] = [];
  if (batches.length) {
    const courseIds = [...new Set(batches.map((b) => b.course_id))];
    const [{ data: chs }, { data: prog }] = await Promise.all([
      supabase.from("chapters").select("course_id, topics(id)").in("course_id", courseIds),
      supabase.from("topic_progress").select("group_id, topic_id").in("group_id", batches.map((b) => b.id)),
    ]);
    progress = batches.map((b) => ({
      id: b.id, name: b.name,
      total: ((chs ?? []) as any[]).filter((c) => c.course_id === b.course_id).reduce((n, c) => n + c.topics.length, 0),
      done: ((prog ?? []) as any[]).filter((p) => p.group_id === b.id).length,
    })).filter((p) => p.total > 0);
  }

  const done = new Set((subs.data ?? []).map((s) => s.homework_id));
  const pendingHw = (homework.data ?? []).filter((h) => !done.has(h.id)).slice(0, 4);
  const mine = (attempts.data ?? []) as Row[];
  const inProgress = new Set(mine.filter((a) => a.status === "in_progress").map((a) => a.exam_id));
  const taken = new Set(mine.filter((a) => a.status === "submitted" && a.mode !== "practice").map((a) => a.exam_id));

  const all = (exams.data ?? []).map((e) => ({ ...e, state: examState(e) }));
  const available = all.filter((e) => e.state === "open" && (!taken.has(e.id) || inProgress.has(e.id) || e.mode === "individual"));
  const upcoming = all.filter((e) => e.state === "upcoming");
  const recent = mine.filter((a) => a.status === "submitted" && a.level !== "none").slice(0, 3);

  return (
    <>
      <PushPrompt />
      <PinnedNotices role="student" supabase={supabase} />
      <div className="card-hero relative mb-6 overflow-hidden rounded-3xl border p-5 shadow-pop sm:p-8">
        <div className="pointer-events-none absolute -right-10 -top-16 h-52 w-52 rounded-full bg-white/25 blur-3xl" aria-hidden />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold sm:text-3xl">Welcome, {profile.full_name.split(" ")[0]}</h1>
            <p className="mt-1 text-sm text-white/80">Your exams, homework and notes in one place.</p>
          </div>
          <Link href="/student/problems/new" className="btn btn-primary no-print"><MessageCirclePlus size={16} aria-hidden /> Ask a question</Link>
        </div>
      </div>

      <div className="stagger mb-7 grid grid-cols-3 gap-3">
        <Stat icon={GraduationCap} label="Open exams" value={available.length} href="/student/exams" />
        <Stat icon={ClipboardCheck} label="Homework due" value={pendingHw.length} tone={pendingHw.length ? "warn" : undefined} href="/student/homework" />
        <Stat icon={CalendarClock} label="Upcoming exams" value={upcoming.length} />
      </div>

      {progress.length > 0 && (
        <Section title="Your syllabus progress" action={<Link href="/student/syllabus" className="link text-sm">Open syllabus</Link>}>
          <div className="grid gap-3 sm:grid-cols-2">
            {progress.map((p) => {
              const pc = Math.round((p.done / p.total) * 100);
              return (
                <Link key={p.id} href="/student/syllabus" className="card card-hover block">
                  <div className="mb-2 flex items-center justify-between gap-2"><span className="truncate font-semibold">{p.name}</span><span className="text-sm font-semibold tabular-nums text-brand">{pc}%</span></div>
                  <ProgressBar value={pc} />
                  <div className="mt-1.5 text-xs text-muted">{p.done} of {p.total} topics covered</div>
                </Link>
              );
            })}
          </div>
        </Section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Available exams" action={<Link href="/student/exams" className="link text-sm">All exams</Link>}>
          {available.length === 0 ? <div className="card text-sm text-muted">Nothing to take right now.</div> : (
            <ul className="card-flat divide-y divide-line">
              {available.map((e) => (
                <li key={e.id}><Link href={`/student/exams/${e.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-sunken">
                  <div className="min-w-0"><div className="truncate font-medium">{e.title}</div><div className="text-sm text-muted">{e.window_end ? `Closes ${fmtDateTime(e.window_end)}` : "Take it any time"}{e.duration_minutes ? ` · ${e.duration_minutes} min` : ""}</div></div>
                  {inProgress.has(e.id) ? <span className="badge badge-warn">Resume</span> : <span className="badge badge-good">Open</span>}
                </Link></li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Upcoming exams">
          {upcoming.length === 0 ? <div className="card text-sm text-muted">No upcoming exams.</div> : (
            <ul className="card-flat divide-y divide-line">
              {upcoming.map((e) => (
                <li key={e.id} className="px-4 py-3"><div className="font-medium">{e.title}</div><div className="text-sm text-muted">Starts {fmtDateTime(e.window_start)}{e.duration_minutes ? ` · ${e.duration_minutes} min` : ""}</div></li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Pending homework" action={<Link href="/student/homework" className="link text-sm">All homework</Link>}>
          {pendingHw.length === 0 ? <div className="card text-sm text-muted">No homework waiting.</div> : (
            <ul className="card-flat divide-y divide-line">
              {pendingHw.map((h) => {
                const late = h.deadline && new Date(h.deadline).getTime() < Date.now();
                return (
                  <li key={h.id}><Link href={`/student/homework/${h.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-sunken">
                    <div className="min-w-0"><div className="truncate font-medium">{h.title}</div><div className="text-sm text-muted">{h.deadline ? `Due ${fmtDateTime(h.deadline)}` : "No deadline"}</div></div>
                    {late ? <span className="badge badge-bad">Overdue</span> : <ArrowRight size={16} className="text-muted" aria-hidden />}
                  </Link></li>
                );
              })}
            </ul>
          )}
        </Section>

        <Section title="Recent results" action={<Link href="/student/results" className="link text-sm">All results</Link>}>
          {recent.length === 0 ? <div className="card text-sm text-muted">Your results will show here.</div> : (
            <ul className="card-flat divide-y divide-line">
              {recent.map((a) => (
                <li key={a.id}><Link href={`/student/exams/${a.exam_id}/result/${a.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-sunken">
                  <div className="min-w-0"><div className="truncate font-medium">{a.exam_title}</div><div className="text-sm text-muted">{a.mode === "practice" ? "Practice · " : ""}{timeAgo(a.submitted_at)}</div></div>
                  <div className="shrink-0 font-serif text-lg font-semibold">{fmtMarks(a.score)}<span className="text-sm font-normal text-muted"> / {fmtMarks(a.total_marks)}</span></div>
                </Link></li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="New notes" action={<Link href="/student/library" className="link text-sm">All notes</Link>}>
          {(notes.data ?? []).length === 0 ? <div className="card text-sm text-muted">No notes yet.</div> : (
            <ul className="card-flat divide-y divide-line">
              {(notes.data ?? []).map((r) => (
                <li key={r.id}><a href={r.drive_url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-sunken"><span className="truncate font-medium">{r.title}</span><span className="shrink-0 text-xs text-muted">{r.subject ?? ""}</span></a></li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Latest notices" action={<Link href="/student/notices" className="link text-sm">All notices</Link>}>
          {(notices.data ?? []).length === 0 ? <div className="card text-sm text-muted">No notices.</div> : (
            <ul className="card-flat divide-y divide-line">
              {(notices.data ?? []).map((n) => (
                <li key={n.id}><Link href="/student/notices" className="block px-4 py-3 hover:bg-sunken"><div className="flex items-center gap-2"><span className="truncate font-medium">{n.title}</span>{n.pinned ? <StatusBadge status="pinned" /> : null}</div>{n.body ? <div className="line-clamp-1 text-sm text-muted">{n.body}</div> : null}</Link></li>
              ))}
            </ul>
          )}
        </Section>
      </div>
      {all.length === 0 && (notes.data ?? []).length === 0 ? <Empty title="Welcome to Tutorly" hint="Your teacher has not shared anything yet. New exams, notes, homework and notices will show up here." /> : null}
    </>
  );
}
