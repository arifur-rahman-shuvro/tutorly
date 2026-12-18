import Link from "next/link";
import { ArrowRight, BookPlus, CalendarCheck, CalendarDays, ClipboardCheck, ClipboardPlus, FilePlus2, GraduationCap, Megaphone, MessageCircleQuestion, UserCheck, UserPlus, Users, UsersRound, Wallet } from "lucide-react";
import { requireTeacher } from "@/lib/auth";
import { Empty, MiniBars, PageHeader, Ring, Section, Stat } from "@/components/ui";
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

  const today = todayDhaka();
  const monthStart = today.slice(0, 7) + "-01";
  const since = new Date(Date.now() - 30 * 86400000 + 6 * 3600000).toISOString().slice(0, 10);
  const [{ data: monthPay }, { count: attTotal }, { count: attOk }] = await Promise.all([
    supabase.from("payments").select("amount").is("voided_at", null).gte("paid_on", monthStart),
    supabase.from("attendance").select("id, lecture_sessions!inner(lecture_date)", { count: "exact", head: true }).gte("lecture_sessions.lecture_date", since),
    supabase.from("attendance").select("id, lecture_sessions!inner(lecture_date)", { count: "exact", head: true }).in("status", ["present", "late"]).gte("lecture_sessions.lecture_date", since),
  ]);
  const collected = (monthPay ?? []).reduce((n, p: any) => n + Number(p.amount), 0);
  const attPct = attTotal ? Math.round(((attOk ?? 0) / attTotal) * 100) : null;
  const dateLabel = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Dhaka" });

  const topIds = [...owing].sort((a, b) => Number(b.outstanding) - Number(a.outstanding)).slice(0, 5);
  const { data: topNames } = topIds.length
    ? await supabase.from("profiles").select("id, full_name").in("id", topIds.map((d) => d.student_id))
    : { data: [] as any[] };
  const nameOf = new Map((topNames ?? []).map((p: any) => [p.id, p.full_name]));
  const topDues = topIds.map((d) => ({ label: nameOf.get(d.student_id) ?? "Student", value: Number(d.outstanding), tone: "bad" as const }));

  const nothingToDo = !pendingProblems && !pendingHw && closing.length === 0;

  return (
    <>
      <div className="glass relative mb-7 overflow-hidden rounded-3xl p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-10 -top-16 h-52 w-52 rounded-full bg-brand/20 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-48 w-48 rounded-full bg-accent/15 blur-3xl" aria-hidden />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-muted">{dateLabel}</p>
            <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">Hello, {profile.full_name.split(" ")[0]}</h1>
            <p className="mt-1 text-sm text-muted">
              {(todays ?? []).length > 0 ? `${(todays ?? []).length} class${(todays ?? []).length === 1 ? "" : "es"} today` : "No classes today"}
              {(pendingProblems || pendingHw) ? ` · ${(pendingProblems ?? 0) + (pendingHw ?? 0)} item${(pendingProblems ?? 0) + (pendingHw ?? 0) === 1 ? "" : "s"} waiting for you` : " · all caught up"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 no-print">
            <Link href="/teacher/calendar" className="btn btn-primary"><CalendarCheck size={16} aria-hidden /> Mark lecture</Link>
            <Link href="/teacher/students/new" className="btn"><UserPlus size={16} aria-hidden /> Add student</Link>
          </div>
        </div>
      </div>

      <div className="stagger mb-7 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat icon={Users} label="Active students" value={active} note={`${list.length} total · ${inactive} inactive`} href="/teacher/students?status=active" />
        <Stat icon={Wallet} label="Collected this month" value={taka(collected)} tone="good" href="/teacher/fees" />
        <Stat icon={Wallet} label="Outstanding fees" value={taka(owedTotal)} tone={owedTotal > 0 ? "bad" : undefined} note={`${owing.length} unpaid`} href="/teacher/fees" />
        <Stat icon={UserCheck} label="Attendance, 30 days" value={attPct == null ? "—" : `${attPct}%`} note={attTotal ? `${attTotal} marks` : "No attendance yet"} href="/teacher/attendance" />
      </div>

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

      <div className="mb-7 grid gap-6 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <h2 className="mb-3 text-base font-semibold">At a glance</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat icon={GraduationCap} label="Ongoing exams" value={ongoing.length} href="/teacher/exams?state=ongoing" />
            <Stat icon={CalendarDays} label="Upcoming exams" value={upcoming.length} href="/teacher/exams?state=upcoming" />
            <Stat icon={UsersRound} label="Batches" value={groups.count ?? 0} href="/teacher/groups" />
            <Stat icon={ClipboardCheck} label="To review" value={(pendingHw ?? 0) + (pendingProblems ?? 0)} tone={(pendingHw ?? 0) + (pendingProblems ?? 0) > 0 ? "warn" : undefined} />
          </div>
        </div>
        <div className="card flex items-center gap-4">
          {attPct == null ? <p className="text-sm text-muted">Attendance insights appear once you take attendance in a class.</p> : (
            <>
              <Ring value={attPct} label="Attendance in the last 30 days" />
              <div className="min-w-0">
                <h2 className="text-base font-semibold">Attendance</h2>
                <p className="text-sm text-muted">{attOk} of {attTotal} marks were present or late in the last 30 days.</p>
              </div>
            </>
          )}
        </div>
      </div>

      {owing.length > 0 && (
        <Section title="Top dues" action={<Link href="/teacher/fees" className="link text-sm">All fees</Link>}>
          <div className="card">
            <MiniBars label="Students with highest outstanding fees" data={topDues} format={taka} />
          </div>
        </Section>
      )}

      <Section title="Quick actions">
        <div className="stagger grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { href: "/teacher/students/new", icon: UserPlus, label: "Add student" },
            { href: "/teacher/groups", icon: UsersRound, label: "Create batch" },
            { href: "/teacher/exams/new", icon: FilePlus2, label: "Create exam" },
            { href: "/teacher/library", icon: BookPlus, label: "Add notes" },
            { href: "/teacher/notices", icon: Megaphone, label: "Add notice" },
            { href: "/teacher/homework/new", icon: ClipboardPlus, label: "Assign homework" },
            { href: "/teacher/calendar", icon: CalendarCheck, label: "Mark lecture" },
            { href: "/teacher/problems", icon: MessageCircleQuestion, label: "Problem Box" },
          ].map((q) => (
            <Link key={q.href + q.label} href={q.href} className="card card-hover flex items-center gap-3 !p-3.5 text-sm font-medium">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><q.icon size={18} aria-hidden /></span>
              {q.label}
            </Link>
          ))}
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
