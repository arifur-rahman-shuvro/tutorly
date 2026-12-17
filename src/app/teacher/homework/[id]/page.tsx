import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { requireTeacher, type Row } from "@/lib/auth";
import { Empty, Field, Flash, PageHeader, Section, StatusBadge } from "@/components/ui";
import { ConfirmButton, CopyButton, SubmitButton } from "@/components/client";
import { HomeworkForm } from "@/components/homework-form";
import { pickerData, selectedTargets } from "@/lib/data";
import { signedUrls } from "@/lib/images";
import { fmtDateTime, timeAgo } from "@/lib/time";
import type { PageProps } from "@/lib/utils";
import { deleteHomework, reviewSubmission } from "../actions";

export const metadata = { title: "Homework" };

export default async function HomeworkDetail({ params, searchParams }: PageProps<{ id: string }>) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireTeacher();
  const { data: hw } = await supabase.from("homework").select("*").eq("id", id).maybeSingle();
  if (!hw) notFound();

  const [{ data: roster }, { data: subs }, picker, selected] = await Promise.all([
    supabase.rpc("homework_roster", { p_homework: id }),
    supabase.from("homework_submissions").select("*, profiles(full_name, student_code)").eq("homework_id", id).order("created_at", { ascending: false }),
    pickerData(supabase),
    selectedTargets(supabase, "homework_id", id),
  ]);
  const rosterRows = (roster ?? []) as Row[];
  const all = (subs ?? []) as Row[];
  // Latest submission per student is the one to review; earlier ones stay visible as history.
  const latest = new Map<string, Row>();
  for (const s of all) if (!latest.has(s.student_id)) latest.set(s.student_id, s);
  const urls = await signedUrls(supabase, all.flatMap((s) => s.image_paths ?? []));
  const missing = rosterRows.filter((r) => !r.submission_id);
  const lateCount = [...latest.values()].filter((s) => s.is_late).length;
  const toReview = [...latest.values()].filter((s) => s.status === "submitted");
  const reviewed = [...latest.values()].filter((s) => s.status === "reviewed");

  const card = (s: Row) => (
    <article key={s.id} className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={`/teacher/students/${s.student_id}`} className="font-semibold hover:underline">{s.profiles?.full_name}</Link>
        <span className="flex items-center gap-2 text-xs text-muted">attempt {s.attempt_no} · {timeAgo(s.created_at)} {s.is_late ? <span className="badge badge-warn">Late</span> : null}<StatusBadge status={s.status} />{s.marks != null ? <b className="text-fg">{Number(s.marks)}{hw.max_marks ? `/${Number(hw.max_marks)}` : ""}</b> : null}</span>
      </div>
      {s.body ? <p className="whitespace-pre-wrap rounded-lg bg-sunken p-3 text-sm leading-relaxed">{s.body}</p> : null}
      {(s.image_paths ?? []).length > 0 && (
        <div className="flex flex-wrap gap-2">{(s.image_paths as string[]).map((p) => urls[p] ? <a key={p} href={urls[p]} target="_blank" rel="noopener noreferrer"><img src={urls[p]} alt="Submitted work" className="h-32 rounded-lg border border-line object-cover" loading="lazy" /></a> : null)}</div>
      )}
      {s.drive_url ? <a href={s.drive_url} target="_blank" rel="noopener noreferrer" className="link inline-flex items-center gap-1 text-sm"><ExternalLink size={14} /> Attached link</a> : null}
      <form action={reviewSubmission} className="space-y-2 border-t border-line pt-3">
        <input type="hidden" name="submission" value={s.id} /><input type="hidden" name="homework" value={id} />
        {((hw.rubric ?? []) as any[]).length > 0 ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {((hw.rubric ?? []) as any[]).map((r, i) => (
              <Field key={i} label={`${r.criterion} (max ${r.max})`}><input name={`rs_${i}`} type="number" min={0} max={r.max} step="0.5" defaultValue={s.rubric_scores?.[i] ?? ""} className="input" /></Field>
            ))}
          </div>
        ) : (
          <Field label={hw.max_marks ? `Marks (out of ${Number(hw.max_marks)})` : "Marks (optional)"}><input name="marks" type="number" min={0} max={hw.max_marks ?? 1000} step="0.5" defaultValue={s.marks ?? ""} className="input w-32" /></Field>
        )}
        <Field label="Feedback"><textarea name="feedback" defaultValue={s.feedback ?? ""} className="input" rows={2} maxLength={3000} /></Field>
        <SubmitButton>{s.status === "reviewed" ? "Update feedback" : "Mark reviewed"}</SubmitButton>
      </form>
    </article>
  );

  return (
    <>
      <div className="mb-2"><Link href="/teacher/homework" className="link text-sm">← Homework</Link></div>
      <PageHeader title={hw.title} subtitle={`${hw.deadline ? `Due ${fmtDateTime(hw.deadline)}` : "No deadline"} · ${rosterRows.length - missing.length} of ${rosterRows.length} submitted`} />
      <Flash ok={sp.ok} err={sp.err} />

      {hw.description ? <div className="card mb-6 whitespace-pre-wrap text-sm leading-relaxed">{hw.description}</div> : null}

      <Section title={`To review (${toReview.length})`}>{toReview.length === 0 ? <Empty title="Nothing waiting for review" /> : <div className="space-y-3">{toReview.map(card)}</div>}</Section>

      {missing.length > 0 && (
        <Section title={`Not submitted (${missing.length})`} action={<CopyButton text={missing.map((m) => m.full_name).join("\n")} label="Copy names" />}>
          <ul className="card-flat divide-y divide-line text-sm">{missing.map((m) => <li key={m.student_id} className="flex justify-between gap-3 px-4 py-2.5"><Link href={`/teacher/students/${m.student_id}`} className="font-medium hover:underline">{m.full_name}</Link><span className="text-xs text-muted">{m.student_code}</span></li>)}</ul>
        </Section>
      )}

      {reviewed.length > 0 && <Section title={`Reviewed (${reviewed.length})`}><div className="space-y-3">{reviewed.map(card)}</div></Section>}

      <details className="mt-8"><summary className="cursor-pointer text-sm font-semibold text-muted">Edit homework or assignment</summary><div className="mt-3"><HomeworkForm hw={hw} picker={picker} selected={selected} /></div></details>
      <form action={deleteHomework} className="mt-6"><input type="hidden" name="id" value={id} /><ConfirmButton message="Delete this homework and all submissions?">Delete homework</ConfirmButton></form>
    </>
  );
}
