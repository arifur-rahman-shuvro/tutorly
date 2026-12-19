import { fillExamFromBank } from "@/app/teacher/bank/actions";
import { RichText } from "@/components/rich-text";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeacher } from "@/lib/auth";
import { Field, Flash, PageHeader, Section, StatusBadge } from "@/components/ui";
import { AssignPicker, ConfirmButton, CopyButton, SubmitButton } from "@/components/client";
import { learivoWarnings, toLearivo } from "@/lib/learivo";
import { optionLabel } from "@/lib/labels";
import { pickerData, selectedTargets } from "@/lib/data";
import { examState, toLocalInput } from "@/lib/time";
import type { PageProps } from "@/lib/utils";
import { deleteExam, duplicateExam, removeExamQuestion, saveExam, setExamStatus } from "../actions";

export const metadata = { title: "Exam" };

export default async function ExamEditor({ params, searchParams }: PageProps<{ id: string }>) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase } = await requireTeacher();
  const isNew = id === "new";
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const [picker, { data: settings }, examRes] = await Promise.all([
    pickerData(supabase),
    supabase.from("settings").select("*").eq("id", 1).single(),
    isNew ? Promise.resolve({ data: null }) : supabase.from("exams").select("*").eq("id", id).maybeSingle(),
  ]);
  const e = examRes.data;
  if (!isNew && !e) notFound();

  type Q = { body: string; marks: number; options: string[]; correct: number; explanation: string; statements: string[]; labelStyle: "en" | "bn" };
  let questions: Q[] = [];
  let subjects: string[] = [];
  let bankTotal = 0;
  let attemptCount = 0;
  let selected: string[] = [];
  if (e) {
    selected = await selectedTargets(supabase, "exam_id", id);
    const { data: v } = await supabase.from("exam_versions").select("id").eq("exam_id", id).eq("version_no", e.current_version).maybeSingle();
    if (v) {
      const [{ data: qs }, { count }] = await Promise.all([
        supabase.from("questions").select("id, body, marks, position, explanation, statements, label_style, options(id, body, position), question_keys(option_id)").eq("version_id", v.id).order("position"),
        supabase.from("attempts").select("id", { count: "exact", head: true }).eq("exam_id", id),
      ]);
      attemptCount = count ?? 0;
      questions = ((qs ?? []) as any[]).map((q) => {
        const opts = [...q.options].sort((a: any, b: any) => a.position - b.position);
        const key = Array.isArray(q.question_keys) ? q.question_keys[0]?.option_id : q.question_keys?.option_id;
        return { body: q.body, marks: Number(q.marks), options: opts.map((o: any) => o.body), correct: Math.max(0, opts.findIndex((o: any) => o.id === key)), explanation: q.explanation ?? "", statements: q.statements ?? [], labelStyle: q.label_style === "bn" ? "bn" : "en" } as Q;
      });
    }
    const [{ data: subj }, { count: bc }] = await Promise.all([
      supabase.from("bank_questions").select("subject").not("subject", "is", null).limit(2000),
      supabase.from("bank_questions").select("id", { count: "exact", head: true }),
    ]);
    subjects = [...new Set((subj ?? []).map((x) => x.subject as string))].sort();
    bankTotal = bc ?? 0;
  }
  const locked = attemptCount > 0;
  const finished = !!e && (e.status === "archived" || (e.status === "published" && !!e.window_end && examState(e) === "closed"));
  const learivoJson = e && questions.length ? toLearivo(questions) : "";
  const tooManyOptions = learivoWarnings(questions);

  return (
    <>
      <div className="mb-2"><Link href="/teacher/exams" className="link text-sm">← Exams</Link></div>
      <PageHeader title={isNew ? "Create exam" : e!.title}
        subtitle={e ? <span className="inline-flex items-center gap-2"><StatusBadge status={e.status} /><span>version {e.current_version}</span>{locked ? <span>· {attemptCount} attempt{attemptCount === 1 ? "" : "s"} so far</span> : null}</span> : undefined}
        actions={e ? <>
          <Link href={`/teacher/exams/${id}/bank`} className="btn">Choose from bank by hand</Link>
          <Link href={`/teacher/exams/${id}/print`} className="btn">Print paper</Link>
          {e.status !== "draft" && <Link href={`/teacher/exams/${id}/results`} className="btn">Results</Link>}
        </> : undefined} />
      <Flash ok={sp.ok} err={sp.err} />

      <form action={saveExam} className="card mb-6 space-y-4">
        <h2 className="text-lg font-semibold">Settings</h2>
        {!isNew && <input type="hidden" name="id" value={id} />}
        <Field label="Title"><input name="title" defaultValue={e?.title} className="input" required maxLength={160} autoFocus={isNew} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Subject"><input name="subject" defaultValue={e?.subject ?? ""} className="input" maxLength={80} /></Field>
          <Field label="Chapter / topic"><input name="topic" defaultValue={e?.topic ?? ""} className="input" maxLength={120} /></Field>
        </div>
        <Field label="Instructions (shown before the exam starts)"><textarea name="instructions" defaultValue={e?.instructions ?? ""} className="input" rows={3} maxLength={3000} /></Field>

        <fieldset className="rounded-lg border border-line p-3">
          <legend className="px-1 text-[13px] font-medium">How it runs</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Mode" hint="Group: a fixed window with a leaderboard, then practice mode. Individual: self-paced, no leaderboard.">
              <select name="mode" defaultValue={e?.mode ?? "group"} className="input"><option value="group">Group competitive</option><option value="individual">Individual self-paced</option></select>
            </Field>
            <Field label="Time per attempt (minutes)" hint="Required for group exams. Leave empty for no timer in self-paced exams."><input name="duration_minutes" type="number" min={1} max={600} defaultValue={e?.duration_minutes ?? (isNew ? settings?.default_duration_minutes : "")} className="input" /></Field>
            <Field label="Opens (Bangladesh time)"><input name="window_start" type="datetime-local" defaultValue={toLocalInput(e?.window_start)} className="input" /></Field>
            <Field label="Closes (Bangladesh time)" hint="After this, the exam turns into practice mode automatically."><input name="window_end" type="datetime-local" defaultValue={toLocalInput(e?.window_end)} className="input" /></Field>
            <Field label="Attempts allowed" hint="Practice attempts after closing are unlimited."><input name="attempt_limit" type="number" min={1} max={20} defaultValue={e?.attempt_limit ?? 1} className="input" /></Field>
            <Field label="Which attempt counts">
              <select name="count_policy" defaultValue={e?.count_policy ?? "first"} className="input"><option value="first">First attempt</option><option value="best">Best attempt</option></select>
            </Field>
            <Field label="Negative marking" hint="Fraction of a question's marks lost for a wrong answer. 0 = off, 0.25 = a quarter."><input name="negative_marks" type="number" step="0.05" min={0} max={1} defaultValue={e?.negative_marks ?? settings?.default_negative_marks ?? 0} className="input" /></Field>
            <Field label="What students see after finishing">
              <select name="result_visibility" defaultValue={e?.result_visibility ?? settings?.default_result_visibility ?? "full"} className="input">
                <option value="full">Score and answer review</option><option value="score">Score only</option><option value="hidden">Nothing</option>
              </select>
            </Field>
          </div>
          <div className="mt-3 space-y-1">
            <label className="flex min-h-[36px] items-center gap-2 text-sm"><input type="checkbox" name="results_after_close" defaultChecked={e?.results_after_close ?? true} className="h-4 w-4 accent-[rgb(var(--brand))]" /> Reveal competitive results only after the window closes (fair for late starters)</label>
            <label className="flex min-h-[36px] items-center gap-2 text-sm"><input type="checkbox" name="leaderboard_visible" defaultChecked={e?.leaderboard_visible ?? true} className="h-4 w-4 accent-[rgb(var(--brand))]" /> Show the leaderboard to students (group exams, after close)</label>
            <label className="flex min-h-[36px] items-center gap-2 text-sm"><input type="checkbox" name="shuffle" defaultChecked={e?.shuffle} className="h-4 w-4 accent-[rgb(var(--brand))]" /> Shuffle question order for each student</label>
          </div>
        </fieldset>

        <AssignPicker groups={picker.groups} students={picker.students} selected={selected} dynamicAll={false} />
        <SubmitButton>{isNew ? "Create exam" : "Save settings"}</SubmitButton>
      </form>

      {e && (
        <>
          <Section title={`Questions (${questions.length})`}>
            {locked && <div className="mb-3 rounded-2xl border border-warn/30 bg-warn/10 px-3 py-2 text-sm text-warn">Students have already attempted this exam. Changing questions creates a new version for future attempts; past answers, marks and results stay exactly as they were.</div>}

            <form action={fillExamFromBank} className="card mb-4 space-y-3">
              <input type="hidden" name="exam" value={id} />
              <div>
                <h3 className="font-semibold">Add questions from the bank</h3>
                <p className="text-sm text-muted">Say how many questions this exam needs. If the bank has more than that, {questions.length ? "more are" : "they are"} picked at random from the matching ones. Every student gets the same questions. The bank has {bankTotal} question{bankTotal === 1 ? "" : "s"}.</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-4">
                <Field label="Questions the exam needs"><input name="total" type="number" min={1} max={300} defaultValue={questions.length || 20} className="input" required /></Field>
                <Field label="Subject"><select name="subject" className="input"><option value="">Any</option>{subjects.map((x) => <option key={x}>{x}</option>)}</select></Field>
                <Field label="Chapter (optional)"><input name="chapter" className="input" maxLength={120} placeholder="Exact chapter name" /></Field>
                <Field label="Difficulty"><select name="difficulty" className="input"><option value="">Any</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></Field>
              </div>
              <SubmitButton>{questions.length ? "Fill up to this number" : "Pick questions"}</SubmitButton>
            </form>

            {questions.length === 0 ? <div className="card text-sm text-muted">No questions yet. Use the box above, or <Link className="link" href={`/teacher/exams/${id}/bank`}>choose by hand</Link>. To add new questions to the bank, open <Link className="link" href="/teacher/bank">Question bank</Link>.</div> : (
              <>
                <ol className="space-y-2">
                  {questions.map((q, i) => (
                    <li key={i} className="card !p-4">
                      <div className="flex items-start justify-between gap-3">
                        <p className="min-w-0 whitespace-pre-wrap text-sm font-medium"><span className="mr-2 text-muted">{i + 1}.</span><RichText text={q.body} /></p>
                        <form action={removeExamQuestion} className="shrink-0"><input type="hidden" name="id" value={id} /><input type="hidden" name="at" value={i} /><ConfirmButton message="Remove this question from the exam? It stays in the bank." className="btn-ghost">Remove</ConfirmButton></form>
                      </div>
                      <p className="mt-1 text-xs text-muted">{q.options.length} options · answer {optionLabel(q.labelStyle, q.correct)} · {q.marks} mark{q.marks === 1 ? "" : "s"}</p>
                    </li>
                  ))}
                </ol>
                <form action={removeExamQuestion} className="mt-3"><input type="hidden" name="id" value={id} /><input type="hidden" name="all" value="1" /><ConfirmButton message="Remove ALL questions from this exam? They stay in the bank." className="btn-ghost">Remove all questions</ConfirmButton></form>
              </>
            )}
          </Section>

          {questions.length > 0 && (
            <div className="card mt-6 space-y-2">
              <h3 className="font-semibold">Get exam questions as JSON for Learivo</h3>
              {finished ? (
                <>
                  <p className="text-sm text-muted">The exam is over. This copies the exam&apos;s questions exactly as they are (nothing added, removed or changed). Import them into Learivo with Add questions, Paste JSON.</p>
                  {tooManyOptions.length > 0 && <p className="rounded-2xl border border-warn/30 bg-warn/10 px-3 py-2 text-sm text-warn">Learivo accepts at most 5 options. Question{tooManyOptions.length === 1 ? "" : "s"} {tooManyOptions.join(", ")} {tooManyOptions.length === 1 ? "has" : "have"} more, so Learivo will not import {tooManyOptions.length === 1 ? "it" : "them"}. They are copied unchanged.</p>}
                  <div className="flex flex-wrap gap-2"><CopyButton text={learivoJson} label="Copy JSON for Learivo" /><a className="btn btn-sm" href={`/teacher/exams/${id}/json`} download>Download file</a></div>
                </>
              ) : <p className="text-sm text-muted">Available when the exam time is over (or the exam is archived).</p>}
            </div>
          )}

          <div className="card mt-6 flex flex-wrap items-center gap-3">
            {e.status !== "published" ? (
              <form action={setExamStatus}><input type="hidden" name="id" value={id} /><input type="hidden" name="to" value="published" /><SubmitButton>Publish exam</SubmitButton></form>
            ) : (
              <form action={setExamStatus}><input type="hidden" name="id" value={id} /><input type="hidden" name="to" value="draft" /><button className="btn">Unpublish (back to draft)</button></form>
            )}
            {e.status !== "archived" ? (
              <form action={setExamStatus}><input type="hidden" name="id" value={id} /><input type="hidden" name="to" value="archived" /><button className="btn">Archive</button></form>
            ) : (
              <form action={setExamStatus}><input type="hidden" name="id" value={id} /><input type="hidden" name="to" value="draft" /><button className="btn">Restore</button></form>
            )}
            <form action={duplicateExam}><input type="hidden" name="id" value={id} /><button className="btn">Duplicate</button></form>
            {!locked && <form action={deleteExam} className="ml-auto"><input type="hidden" name="id" value={id} /><ConfirmButton message="Delete this exam permanently?">Delete</ConfirmButton></form>}
          </div>
        </>
      )}
    </>
  );
}
