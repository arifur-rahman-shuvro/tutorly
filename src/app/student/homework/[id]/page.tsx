import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { requireStudent, type Row } from "@/lib/auth";
import { Field, Flash, PageHeader, StatusBadge } from "@/components/ui";
import { ImageInput, SubmitButton } from "@/components/client";
import { signedUrls } from "@/lib/images";
import { fmtDateTime, timeAgo } from "@/lib/time";
import type { PageProps } from "@/lib/utils";
import { submitHomework } from "../actions";

export const metadata = { title: "Homework" };

export default async function StudentHomeworkDetail({ params, searchParams }: PageProps<{ id: string }>) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireStudent();
  const { data: hw } = await supabase.from("homework").select("*").eq("id", id).maybeSingle();
  if (!hw) notFound();
  const { data: subs } = await supabase.from("homework_submissions").select("*").eq("homework_id", id).order("attempt_no", { ascending: false });
  const list = (subs ?? []) as Row[];
  const urls = await signedUrls(supabase, list.flatMap((s) => s.image_paths ?? []));
  const closed = !!hw.deadline && new Date(hw.deadline).getTime() < Date.now();
  const canSubmit = (!closed || hw.allow_late) && (list.length === 0 || hw.allow_resubmit);

  return (
    <>
      <div className="mb-2"><Link href="/student/homework" className="link text-sm">← Homework</Link></div>
      <PageHeader title={hw.title} subtitle={[hw.subject, hw.topic, hw.deadline ? `${closed ? "Was due" : "Due"} ${fmtDateTime(hw.deadline)}` : "No deadline"].filter(Boolean).join(" · ")} />
      <Flash ok={sp.ok} err={sp.err} />
      {hw.description ? <div className="card mb-4 whitespace-pre-wrap text-sm leading-relaxed">{hw.description}</div> : null}
      {hw.reference_url ? <a href={hw.reference_url} target="_blank" rel="noopener noreferrer" className="btn btn-sm mb-4"><ExternalLink size={14} /> Open reference</a> : null}

      {closed && hw.allow_late && canSubmit ? <p className="mb-3 text-sm text-muted">The deadline has passed. You can still submit, but it will be marked late.</p> : null}
      {canSubmit ? (
        <form action={submitHomework} className="card mb-6 max-w-2xl space-y-4">
          <input type="hidden" name="homework" value={id} />
          <h2 className="font-semibold">{list.length ? "Submit again" : "Your answer"}</h2>
          <Field label="Written answer"><textarea name="body" className="input" rows={5} maxLength={8000} /></Field>
          {hw.allow_images ? <ImageInput name="image" label="Photo of your work (optional)" /> : null}
          <Field label="Google Drive link (optional)"><input name="drive_url" className="input" inputMode="url" placeholder="https://drive.google.com/…" /></Field>
          <SubmitButton>Submit homework</SubmitButton>
        </form>
      ) : closed && !hw.allow_late && list.length === 0 ? <p className="card mb-6 text-sm text-muted">The deadline has passed, so this can no longer be submitted.</p> : null}

      {list.length > 0 && <h2 className="mb-2 font-semibold">Your submissions</h2>}
      <div className="space-y-3">
        {list.map((s) => (
          <article key={s.id} className="card space-y-3">
            <div className="flex items-center justify-between text-xs text-muted"><span>Attempt {s.attempt_no} · {timeAgo(s.created_at)}</span><span className="flex items-center gap-2">{s.is_late ? <span className="badge badge-warn">Late</span> : null}<StatusBadge status={s.status} /></span></div>
            {s.marks != null ? <div className="text-sm"><b>Marks: {Number(s.marks)}{hw.max_marks ? ` / ${Number(hw.max_marks)}` : ""}</b>{Array.isArray(s.rubric_scores) && (hw.rubric ?? []).length ? <span className="text-muted"> · {(hw.rubric as any[]).map((r, i) => `${r.criterion} ${s.rubric_scores[i] ?? 0}/${r.max}`).join(", ")}</span> : null}</div> : null}
            {s.body ? <p className="whitespace-pre-wrap rounded-lg bg-sunken p-3 text-sm">{s.body}</p> : null}
            {(s.image_paths ?? []).map((p: string) => urls[p] ? <a key={p} href={urls[p]} target="_blank" rel="noopener noreferrer"><img src={urls[p]} alt="Your submitted work" className="h-32 rounded-lg border border-line object-cover" loading="lazy" /></a> : null)}
            {s.drive_url ? <a href={s.drive_url} target="_blank" rel="noopener noreferrer" className="link inline-flex items-center gap-1 text-sm"><ExternalLink size={14} /> Your link</a> : null}
            {s.feedback ? <div className="rounded-lg border border-line p-3 text-sm"><div className="mb-1 text-xs font-semibold uppercase text-muted">Teacher feedback</div><p className="whitespace-pre-wrap">{s.feedback}</p></div> : null}
          </article>
        ))}
      </div>
    </>
  );
}
