import Link from "next/link";
import { ArrowRight, BookPlus, CalendarCheck, ClipboardPlus, FilePlus2, Megaphone, UserPlus, UsersRound } from "lucide-react";
import { requireTeacher } from "@/lib/auth";
import { Empty, PageHeader, Section, Stat } from "@/components/ui";
import { fmtDateTime, timeAgo } from "@/lib/time";
import { fmtMarks, taka } from "@/lib/utils";
import { totalsByVersion } from "@/lib/data";
import { todayDhaka } from "@/lib/time";

export const metadata = { title: "Today" };

export default async function TeacherToday() {
  const { supabase, profile } = await requireTeacher();
  const now = new Date();
  const in24 = new Date(now.getTime() + 24 * 3600 * 1000).toISOString();

  const [students, groups, problems, submissions, exams, recent, activity] = await Promise.all([
    supabase.from("profiles").select("status").eq("role", "student"),
    supabase.from("groups").select("id", { count: "exact", head: true }).is("archived_at", null),
    supabase.from("problems").select("id, subject, body, created_at, profiles(full_name)").eq("status", "pending").is("archived_at", null).order("created_at").limit(5),
    supabase.from("homework_submissions").select("id, homework_id, created_at, profiles(full_name), homework(title)").eq("status", "submitted").order("created_at").limit(5),
    supabase.from("exams").select("id, title, mode, window_start, window_end").eq("status", "published"),
    supabase.from("attempts").select("id, exam_id, version_id, score, mode, submitted_at, exams(title), profiles(full_name)").eq("status", "submitted").neq("mode", "practice").order("submitted_at", { ascending: false }).limit(6),
    supabase.from("activity_log").select("id, summary, link, created_at").order("created_at", { ascending: false }).limit(8),
  ]);

  const list = students.data ?? [];
  const active = list.filter((s) => s.status === "active").length;
  const inactive = list.filter((s) => s.status === "inactive").length;
  const ex = exams.data ?? [];
  const t = (v: string) => new Date(v).getTime();
  const ongoing = ex.filter((e) => e.window_start && e.window_end && t(e.window_start) <= now.getTime() && t(e.window_end) >= now.getTime());
  const upcoming = ex.filter((e) => e.window_start && t(e.window_start) > now.getTime()).sort((a, b) => t(a.window_start) - t(b.window_start));
  const closing = ongoing.filter((e) => t(e.window_end) <= t(in24));

  const [{ count: pendingProblems }, { count: pendingHw }] = await Promise.all([
    supabase.from("problems").select("id", { count: "exact", head: true }).eq("status", "pending").is("archived_at", null),
    supabase.from("homework_submissions").select("id", { count: "exact", head: true }).eq("status", "submitted"),
  ]);
  const totals = await totalsByVersion(supabase, (recent.data ?? []).map((r) => r.version_id));

  const { data: todays } = await supabase.from("lecture_sessions").select("id, status, start_time, topic, groups(name)").eq("lecture_date", todayDhaka()).order("start_time", { nullsFirst: false });

  const { data: dueRows } = await supabase.rpc("fee_dues", { p_group: null });
  const owing = ((dueRows ?? []) as any[]).filter((d) => Number(d.outstanding) > 0);
  const owedTotal = owing.reduce((n, d) => n + Number(d.outstanding), 0);

  const nothingToDo = !pendingProblems && !pendingHw && closing.length === 0;

  return (
    <>
      <PageHeader title={`Hello, ${profile.full_name.split(" ")[0]}`} subtitle="Here is what needs you today." />

      <Section title="Today's classes">
        {(todays ?? []).length === 0 ? <div className="card text-sm text-muted">No classes on the calendar today.</div> : (
          <ul className="card-flat divide-y divide-line text-sm">
            {((todays ?? []) as any[]).map((c) => (
              <li key={c.id}><Link href={`/teacher/sessions/${c.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-sunken">
                <span className="min-w-0 truncate"><b>{c.groups?.name}</b>{c.start_time ? ` · ${c.start_time.slice(0, 5)}` : ""}{c.topic ? ` · ${c.topic}` : ""}</span>
                <span className="badge shrink-0">{c.status === "held" ? "Take attendance" : c.status}</span>
              </Link></li>
            ))}
          </ul>
        )}
      </Section>

      {owing.length > 0 && (
        <Link href="/teacher/fees" className="card mb-6 flex items-center justify-between gap-3 hover:bg-sunken">
          <span className="text-sm"><b>{owing.length}</b> fee{owing.length === 1 ? "" : "s"} outstanding</span>
          <span className="font-semibold text-red-600">{taka(owedTotal)}</span>
        </Link>
      )}

      <Section title="Needs your attention">
        {nothingToDo ? (
          <div className="card text-sm text-muted">You are all caught up. No open questions, no homework waiting for review, no exams closing soon.</div>
        ) : (
          <div className="grid gap-3 md:grid-cols-3">
            <div className="card">
              <div className="mb-2 flex items-center justify-between"><h3 className="font-semibold">Unanswered questions</h3><span className="badge badge-warn">{pendingProblems ?? 0}</span></div>
              {(problems.data ?? []).length === 0 ? <p className="text-sm text-muted">None.</p> : (
                <ul className="space-y-2 text-sm">
                  {(problems.data ?? []).map((p: any) => (
                    <li key={p.id}><Link href={`/teacher/problems/${p.id}`} className="block rounded-lg px-2 py-1.5 hover:bg-sunken"><span className="font-medium">{p.profiles?.full_name}</span><span className="line-clamp-1 text-muted">{p.body}</span></Link></li>
                  ))}
                </ul>
              )}
              <Link href="/teacher/problems?status=pending" className="link mt-2 inline-flex items-center gap-1 text-sm">Open Problem Box <ArrowRight size={14} /></Link>
            </div>
            <div className="card">
              <div className="mb-2 flex items-center justify-between"><h3 className="font-semibold">Homework to review</h3><span className="badge badge-warn">{pendingHw ?? 0}</span></div>
              {(submissions.data ?? []).length === 0 ? <p className="text-sm text-muted">None.</p> : (
                <ul className="space-y-2 text-sm">
                  {(submissions.data ?? []).map((s: any) => (
                    <li key={s.id}><Link href={`/teacher/homework/${s.homework_id}`} className="block rounded-lg px-2 py-1.5 hover:bg-sunken"><span className="font-medium">{s.profiles?.full_name}</span><span className="line-clamp-1 text-muted">{s.homework?.title}</span></Link></li>
                  ))}
                </ul>
              )}
              <Link href="/teacher/homework" className="link mt-2 inline-flex items-center gap-1 text-sm">Open Homework <ArrowRight size={14} /></Link>
            </div>
            <div className="card">
              <div className="mb-2 flex items-center justify-between"><h3 className="font-semibold">Exams closing within 24h</h3><span className="badge badge-warn">{closing.length}</span></div>
              {closing.length === 0 ? <p className="text-sm text-muted">None.</p> : (
                <ul className="space-y-2 text-sm">
                  {closing.map((e) => (
                    <li key={e.id}><Link href={`/teacher/exams/${e.id}/results`} className="block rounded-lg px-2 py-1.5 hover:bg-sunken"><span className="font-medium">{e.title}</span><span className="block text-muted">closes {fmtDateTime(e.window_end)}</span></Link></li>
                  ))}
                </ul>
              )}
              <Link href="/teacher/exams" className="link mt-2 inline-flex items-center gap-1 text-sm">Open Exams <ArrowRight size={14} /></Link>
            </div>
          </div>
        )}
      </Section>

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <Stat label="Total students" value={list.length} href="/teacher/students" />
        <Stat label="Active" value={active} href="/teacher/students?status=active" />
        <Stat label="Inactive" value={inactive} href="/teacher/students?status=inactive" />
        <Stat label="Groups" value={groups.count ?? 0} href="/teacher/groups" />
        <Stat label="Ongoing exams" value={ongoing.length} href="/teacher/exams?state=ongoing" />
        <Stat label="Upcoming exams" value={upcoming.length} href="/teacher/exams?state=upcoming" />
      </div>

      <Section title="Quick actions">
        <div className="flex flex-wrap gap-2">
          <Link href="/teacher/students/new" className="btn"><UserPlus size={16} /> Add student</Link>
          <Link href="/teacher/groups" className="btn"><UsersRound size={16} /> Create group</Link>
          <Link href="/teacher/exams/new" className="btn"><FilePlus2 size={16} /> Create exam</Link>
          <Link href="/teacher/library" className="btn"><BookPlus size={16} /> Add notes</Link>
          <Link href="/teacher/notices" className="btn"><Megaphone size={16} /> Add notice</Link>
          <Link href="/teacher/homework/new" className="btn"><ClipboardPlus size={16} /> Assign homework</Link>
          <Link href="/teacher/calendar" className="btn"><CalendarCheck size={16} /> Mark lecture</Link>
        </div>
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Recent results" action={<Link href="/teacher/results" className="link text-sm">All results</Link>}>
          {(recent.data ?? []).length === 0 ? <Empty title="No results yet" hint="Results appear here as students finish exams." /> : (
            <div className="card-flat divide-y divide-line">
              {(recent.data ?? []).map((r: any) => (
                <Link key={r.id} href={`/teacher/exams/${r.exam_id}/attempts/${r.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-sunken">
                  <div className="min-w-0"><div className="truncate font-medium">{r.profiles?.full_name}</div><div className="truncate text-sm text-muted">{r.exams?.title} · {timeAgo(r.submitted_at)}</div></div>
                  <div className="shrink-0 font-serif text-lg font-semibold">{fmtMarks(r.score)}<span className="text-sm font-normal text-muted"> / {fmtMarks(totals[r.version_id])}</span></div>
                </Link>
              ))}
            </div>
          )}
        </Section>
        <Section title="Recent activity">
          {(activity.data ?? []).length === 0 ? <Empty title="Nothing yet" hint="Student activity such as submissions and questions shows up here." /> : (
            <ul className="card-flat divide-y divide-line text-sm">
              {(activity.data ?? []).map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  {a.link ? <Link href={a.link} className="min-w-0 truncate hover:underline">{a.summary}</Link> : <span className="truncate">{a.summary}</span>}
                  <span className="shrink-0 text-xs text-muted">{timeAgo(a.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}
