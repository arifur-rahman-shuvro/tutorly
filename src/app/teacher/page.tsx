import { PinnedNotices } from "@/components/pinned-notices";
import { PushPrompt } from "@/components/push-settings";
import Link from "next/link";
import { ArrowRight, BookPlus, Database, CalendarCheck, CalendarDays, ClipboardCheck, ClipboardPlus, FilePlus2, GraduationCap, Megaphone, MessageCircleQuestion, UserPlus, Users, UsersRound, Wallet } from "lucide-react";
import { requireTeacher } from "@/lib/auth";
import { Avatar, Empty, MiniBars, Section, Stat } from "@/components/ui";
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


  const { data: dueRows } = await supabase.rpc("fee_dues", { p_group: null });
  const owing = ((dueRows ?? []) as any[]).filter((d) => Number(d.outstanding) > 0);
  const owedTotal = owing.reduce((n, d) => n + Number(d.outstanding), 0);

  const today = todayDhaka();
  const monthStart = today.slice(0, 7) + "-01";
  const monthEnd = today.slice(0, 7) + "-31";
  const [{ data: monthPay }, { count: taughtThisMonth }, { count: taughtToday }] = await Promise.all([
    supabase.from("payments").select("amount").is("voided_at", null).gte("paid_on", monthStart),
    supabase.from("teaching_days").select("id", { count: "exact", head: true }).gte("teaching_date", monthStart).lte("teaching_date", monthEnd),
    supabase.from("teaching_days").select("id", { count: "exact", head: true }).eq("teaching_date", today),
  ]);
  const collected = (monthPay ?? []).reduce((n, p: any) => n + Number(p.amount), 0);
  const dateLabel = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Dhaka" });

  const topIds = [...owing].sort((a, b) => Number(b.outstanding) - Number(a.outstanding)).slice(0, 5);
  const { data: topNames } = topIds.length
    ? await supabase.from("profiles").select("id, full_name").in("id", topIds.map((d) => d.student_id))
    : { data: [] as any[] };
  const nameOf = new Map((topNames ?? []).map((p: any) => [p.id, p.full_name]));
  const topDues = topIds.map((d) => ({ label: nameOf.get(d.student_id) ?? "Student", value: Number(d.outstanding), tone: "bad" as const }));

  // One student only: show them directly, no need to dig through lists.
  const { data: only } = active === 1 ? await supabase.from("profiles").select("id, full_name").eq("role", "student").eq("status", "active").maybeSingle() : { data: null };

  const { data: resetReqs } = await supabase.from("password_reset_requests").select("id, student_id, created_at, profiles!inner(full_name, student_code)").eq("status", "open").order("created_at", { ascending: false }).limit(5);
  const resets = (resetReqs ?? []) as unknown as { id: string; student_id: string; created_at: string; profiles: { full_name: string; student_code: string } }[];

  const { data: lastBackup } = await supabase.from("audit_logs").select("created_at").eq("action", "backup.export").order("created_at", { ascending: false }).limit(1).maybeSingle();
  const backupAge = lastBackup ? Math.floor((now.getTime() - new Date(lastBackup.created_at).getTime()) / 86400000) : null;

  const nothingToDo = !pendingProblems && !pendingHw && closing.length === 0;

  return (
    <>
      <PushPrompt />
      <PinnedNotices role="teacher" supabase={supabase} />
      {(backupAge === null || backupAge >= 14) && active > 0 && (
        <section className="card mb-5 border-warn/40" aria-label="Backup reminder">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">Back up your data</h2>
              <p className="text-sm text-muted">{backupAge === null ? "You have not downloaded a backup yet." : `Your last backup was ${backupAge} days ago.`} The free database plan has no automatic backup, so save a copy to your phone now and then.</p>
            </div>
            <a href="/teacher/export" className="btn btn-sm shrink-0"><Database size={14} aria-hidden /> Download backup</a>
          </div>
        </section>
      )}
      {resets.length > 0 && (
        <section className="card mb-5 border-warn/40" aria-label="Password reset requests">
          <h2 className="text-base font-semibold">Password reset requests</h2>
          <p className="mb-2 text-sm text-muted">These students proved their ID and phone number. Open the profile and set a new password.</p>
          <ul className="divide-y divide-line">
            {resets.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 truncate"><span className="font-medium">{r.profiles.full_name}</span> <span className="text-sm text-muted">{r.profiles.student_code} · {timeAgo(r.created_at)}</span></span>
                <Link href={`/teacher/students/${r.student_id}`} className="btn btn-sm shrink-0">Reset password</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="card-hero relative mb-7 overflow-hidden rounded-3xl border p-5 shadow-pop sm:p-8">
        <div className="pointer-events-none absolute -right-10 -top-16 h-52 w-52 rounded-full bg-white/25 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-48 w-48 rounded-full bg-pink/40 blur-3xl" aria-hidden />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-white/80">{dateLabel}</p>
            <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">Hello, {profile.full_name.split(" ")[0]}</h1>
            <p className="mt-1 text-sm text-white/80">
              {taughtToday ? "Today is marked as a teaching day" : "Today is not marked yet"}
              {(pendingProblems || pendingHw) ? ` · ${(pendingProblems ?? 0) + (pendingHw ?? 0)} item${(pendingProblems ?? 0) + (pendingHw ?? 0) === 1 ? "" : "s"} waiting for you` : " · all caught up"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 no-print">
            <Link href="/teacher/calendar" className="btn btn-primary"><CalendarCheck size={16} aria-hidden /> Teaching Calendar</Link>
            <Link href="/teacher/students/new" className="btn"><UserPlus size={16} aria-hidden /> Add student</Link>
          </div>
        </div>
      </div>

      <div className="stagger mb-7 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat hue="brand" icon={Users} label="Active students" value={active} note={`${list.length} total · ${inactive} inactive`} href="/teacher/students?status=active" />
        <Stat icon={Wallet} label="Collected this month" value={taka(collected)} tone="good" href="/teacher/fees" />
        <Stat icon={Wallet} label="Outstanding fees" value={taka(owedTotal)} tone={owedTotal > 0 ? "bad" : undefined} note={`${owing.length} unpaid`} href="/teacher/fees" />
        <Stat hue="sky" icon={CalendarDays} label="Teaching days this month" value={taughtThisMonth ?? 0} note={taughtToday ? "Today marked" : "Today not marked"} href="/teacher/calendar" />
      </div>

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

      <div className="mb-7">
        <div className="card">
          <h2 className="mb-3 text-base font-semibold">At a glance</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat hue="accent" icon={GraduationCap} label="Ongoing exams" value={ongoing.length} href="/teacher/exams?state=ongoing" />
            <Stat hue="pink" icon={CalendarDays} label="Upcoming exams" value={upcoming.length} href="/teacher/exams?state=upcoming" />
            <Stat hue="amber" icon={UsersRound} label="Batches" value={groups.count ?? 0} href="/teacher/groups" />
            <Stat icon={ClipboardCheck} label="To review" value={(pendingHw ?? 0) + (pendingProblems ?? 0)} tone={(pendingHw ?? 0) + (pendingProblems ?? 0) > 0 ? "warn" : undefined} />
          </div>
        </div>
      </div>

      {owing.length > 0 && (
        <Section title="Top dues" action={<Link href="/teacher/fees" className="link text-sm">All fees</Link>}>
          <div className="card">
            <MiniBars label="Students with highest outstanding fees" data={topDues} format={taka} />
          </div>
        </Section>
      )}

      {only && (
        <Section title="Your student">
          <div className="card flex flex-wrap items-center gap-3">
            <Avatar name={only.full_name} />
            <div className="min-w-0 flex-1"><div className="truncate font-semibold">{only.full_name}</div><div className="text-xs text-muted">Everything for this student, one tap away.</div></div>
            <div className="flex flex-wrap gap-2">
              <Link className="btn btn-sm" href={`/teacher/students/${only.id}`}>Profile</Link>
              <Link className="btn btn-sm" href={`/teacher/students/${only.id}/report`}>Progress report</Link>
              <Link className="btn btn-sm" href={`/teacher/fees/student/${only.id}`}>Fees</Link>
            </div>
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
            { href: "/teacher/calendar", icon: CalendarCheck, label: "Teaching Calendar" },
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
