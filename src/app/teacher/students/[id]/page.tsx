import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeacher } from "@/lib/auth";
import { Empty, Field, Flash, PageHeader, Section, Spark, StatusBadge } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/client";
import { fmtDate, fmtDateTime, fmtDuration, timeAgo } from "@/lib/time";
import { fmtMarks, pct, type PageProps } from "@/lib/utils";
import { totalsByVersion } from "@/lib/data";
import { eraseStudent, removePersonalData, resetPassword, setStatus, setStudentGroups, updateStudent } from "../actions";

export const metadata = { title: "Student" };

export default async function StudentProfile({ params, searchParams }: PageProps<{ id: string }>) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireTeacher();

  const { data: s } = await supabase.from("profiles").select("*").eq("id", id).eq("role", "student").maybeSingle();
  if (!s) notFound();

  const [{ data: groups }, { data: memberships }, { data: enrollHistory }, { data: attempts }, { data: hw }, { data: problems }] = await Promise.all([
    supabase.from("groups").select("id, name").is("archived_at", null).order("name"),
    supabase.from("group_members").select("group_id").eq("student_id", id).is("left_at", null),
    supabase.from("batch_enrollments").select("id, event, at, groups(name)").eq("student_id", id).order("at", { ascending: false }).limit(30),
    supabase.from("attempts").select("id, exam_id, version_id, mode, score, time_taken_s, submitted_at, exams(title)").eq("student_id", id).eq("status", "submitted").order("submitted_at", { ascending: false }).limit(100),
    supabase.from("homework_submissions").select("id, homework_id, status, created_at, homework(title)").eq("student_id", id).order("created_at", { ascending: false }).limit(20),
    supabase.from("problems").select("id, body, status, created_at").eq("student_id", id).order("created_at", { ascending: false }).limit(10),
  ]);
  const inGroups = new Set((memberships ?? []).map((m) => m.group_id));
  const totals = await totalsByVersion(supabase, (attempts ?? []).map((a) => a.version_id));
  const graded = (attempts ?? []).filter((a) => a.mode !== "practice");
  const percents = graded.map((a) => pct(Number(a.score), totals[a.version_id] ?? 0));
  const avg = percents.length ? Math.round(percents.reduce((x, y) => x + y, 0) / percents.length) : null;
  const history = [...percents].reverse();
  const removed = s.status === "removed";

  return (
    <>
      <div className="mb-2"><Link href="/teacher/students" className="link text-sm">← Students</Link></div>
      <PageHeader
        title={s.full_name}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><span className="font-mono">{s.student_code}</span><StatusBadge status={s.status} /><span>Added {fmtDate(s.created_at)}</span></span>}
      />
      <Flash ok={sp.ok} err={sp.err} />

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <div className="card"><div className="text-xs font-medium uppercase tracking-wide text-muted">Average score</div><div className="mt-1 font-serif text-3xl font-semibold">{avg == null ? "—" : `${avg}%`}</div><div className="mt-1 text-xs text-muted">{graded.length} graded attempt{graded.length === 1 ? "" : "s"}</div></div>
        <div className="card sm:col-span-2"><div className="text-xs font-medium uppercase tracking-wide text-muted">Score trend (oldest to newest)</div><div className="mt-2"><Spark values={history} label="Score percentage over time" /></div></div>
      </div>

      {!removed && (
        <div className="grid gap-4 lg:grid-cols-2">
          <form action={updateStudent} className="card space-y-3">
            <h2 className="text-lg font-semibold">Details</h2>
            <input type="hidden" name="id" value={id} />
            <Field label="Full name"><input name="name" defaultValue={s.full_name} className="input" required minLength={2} maxLength={120} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Phone" hint="Required."><input name="phone" defaultValue={s.phone ?? ""} className="input" inputMode="tel" required /></Field>
              <Field label="Recovery email" hint="Optional. For password reset codes."><input name="email" type="email" defaultValue={s.recovery_email ?? ""} className="input" /></Field>
              <Field label="Guardian contact"><input name="guardian" defaultValue={s.guardian_phone ?? ""} className="input" inputMode="tel" /></Field>
            </div>
            <SubmitButton>Save</SubmitButton>
          </form>

          <form action={setStudentGroups} className="card space-y-3">
            <h2 className="text-lg font-semibold">Groups</h2>
            <input type="hidden" name="id" value={id} />
            {(groups ?? []).length === 0 ? <p className="text-sm text-muted">No groups yet. <Link href="/teacher/groups" className="link">Create one</Link>.</p> : (
              <div className="flex flex-wrap gap-2">
                {(groups ?? []).map((g) => (
                  <label key={g.id} className="flex min-h-[38px] items-center gap-2 rounded-lg border border-line px-3 text-sm">
                    <input type="checkbox" name="groups" value={g.id} defaultChecked={inGroups.has(g.id)} className="h-4 w-4 accent-[rgb(var(--brand))]" />{g.name}
                  </label>
                ))}
              </div>
            )}
            <p className="hint">Moving a student between groups: tick the new one, untick the old one. Past results are never removed.</p>
            <SubmitButton>Save groups</SubmitButton>
          </form>

          <form action={resetPassword} className="card space-y-3">
            <h2 className="text-lg font-semibold">Password</h2>
            <input type="hidden" name="id" value={id} />
            <Field label="New password" hint="Leave empty to generate a random one. The result is shown on a printable sheet."><input name="password" className="input" autoComplete="off" minLength={6} maxLength={100} /></Field>
            <SubmitButton>Reset password</SubmitButton>
          </form>

          <div className="card space-y-3">
            <h2 className="text-lg font-semibold">Access</h2>
            {s.status === "active" ? (
              <>
                <p className="text-sm text-muted">Deactivating blocks login immediately and hides this student from active lists. All results and history are kept, and you can reactivate any time.</p>
                <form action={setStatus}><input type="hidden" name="id" value={id} /><input type="hidden" name="to" value="inactive" /><ConfirmButton message="Deactivate this student? They will be logged out and unable to log in. History is kept.">Deactivate student</ConfirmButton></form>
              </>
            ) : (
              <>
                <p className="text-sm text-muted">This student cannot log in. Their history is preserved.</p>
                <form action={setStatus}><input type="hidden" name="id" value={id} /><input type="hidden" name="to" value="active" /><SubmitButton>Reactivate student</SubmitButton></form>
              </>
            )}
          </div>
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Section title="Batch history" action={<span className="flex gap-3"><Link href={`/teacher/students/${id}/report`} className="link text-sm">Progress report</Link><Link href={`/teacher/fees/student/${id}`} className="link text-sm">Fees</Link></span>}>
          {(enrollHistory ?? []).length === 0 ? <Empty title="Not enrolled in any batch yet" /> : (
            <ul className="card-flat divide-y divide-line text-sm">
              {((enrollHistory ?? []) as any[]).map((h) => (
                <li key={h.id} className="flex items-center justify-between gap-3 px-4 py-2">
                  <span className="min-w-0 truncate"><b>{h.groups?.name ?? "Batch"}</b> <span className="text-muted">{({ joined: "joined", left: "left", transferred_in: "transferred in", transferred_out: "transferred out" } as Record<string, string>)[h.event] ?? h.event}</span></span>
                  <span className="shrink-0 text-xs text-muted">{fmtDateTime(h.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Exam history">
          {graded.length + (attempts ?? []).filter((a) => a.mode === "practice").length === 0 ? <Empty title="No exam attempts yet" /> : (
            <div className="card-flat divide-y divide-line">
              {(attempts ?? []).slice(0, 20).map((a: any) => (
                <Link key={a.id} href={`/teacher/exams/${a.exam_id}/attempts/${a.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-sunken">
                  <div className="min-w-0"><div className="truncate font-medium">{a.exams?.title}</div><div className="text-sm text-muted">{a.mode} · {fmtDateTime(a.submitted_at)} · {fmtDuration(a.time_taken_s)}</div></div>
                  <div className="shrink-0 font-serif text-lg font-semibold">{fmtMarks(a.score)}<span className="text-sm font-normal text-muted"> / {fmtMarks(totals[a.version_id])}</span></div>
                </Link>
              ))}
            </div>
          )}
        </Section>
        <div>
          <Section title="Homework">
            {(hw ?? []).length === 0 ? <Empty title="No homework submitted" /> : (
              <ul className="card-flat divide-y divide-line text-sm">
                {(hw ?? []).map((h: any) => (
                  <li key={h.id}><Link href={`/teacher/homework/${h.homework_id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-sunken"><span className="truncate">{h.homework?.title}</span><StatusBadge status={h.status} /></Link></li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Questions asked">
            {(problems ?? []).length === 0 ? <Empty title="No questions" /> : (
              <ul className="card-flat divide-y divide-line text-sm">
                {(problems ?? []).map((p) => (
                  <li key={p.id}><Link href={`/teacher/problems/${p.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-sunken"><span className="truncate">{p.body}</span><span className="flex shrink-0 items-center gap-2"><span className="text-xs text-muted">{timeAgo(p.created_at)}</span><StatusBadge status={p.status} /></span></Link></li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>

      {!removed && (
        <details className="card mt-8 border-bad/30">
          <summary className="cursor-pointer text-sm font-semibold text-bad">Danger zone: permanent deletion</summary>
          <div className="mt-4 grid gap-6 lg:grid-cols-2">
            <form action={removePersonalData} className="space-y-3">
              <h3 className="font-semibold">Remove personal data, keep scores</h3>
              <p className="text-sm text-muted">Deletes the name, contact details, login and uploaded images. Marks stay in exam results and averages as “Former student”. Cannot be undone.</p>
              <input type="hidden" name="id" value={id} />
              <Field label={`Type ${s.student_code} to confirm`}><input name="confirm" className="input" autoComplete="off" required /></Field>
              <ConfirmButton message="Remove this student's personal data? This cannot be undone.">Remove personal data</ConfirmButton>
            </form>
            <form action={eraseStudent} className="space-y-3">
              <h3 className="font-semibold">Erase everything</h3>
              <p className="text-sm text-muted">Deletes the student and every attempt, answer, submission and question. Group averages and leaderboards will change. Cannot be undone. Deactivate instead if the tuition simply ended.</p>
              <input type="hidden" name="id" value={id} />
              <Field label={`Type ${s.student_code} to confirm`}><input name="confirm" className="input" autoComplete="off" required /></Field>
              <ConfirmButton message="Permanently erase this student and ALL of their records? This cannot be undone.">Erase everything</ConfirmButton>
            </form>
          </div>
        </details>
      )}
    </>
  );
}
