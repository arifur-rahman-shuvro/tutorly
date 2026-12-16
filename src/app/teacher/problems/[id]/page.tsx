import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeacher, type Row } from "@/lib/auth";
import { Field, Flash, PageHeader, StatusBadge } from "@/components/ui";
import { ImageInput, SubmitButton } from "@/components/client";
import { signedUrls } from "@/lib/images";
import { timeAgo } from "@/lib/time";
import type { PageProps } from "@/lib/utils";
import { replyProblem, setProblemState } from "../actions";

export const metadata = { title: "Question" };

export default async function TeacherProblem({ params, searchParams }: PageProps<{ id: string }>) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireTeacher();
  const { data: p } = await supabase.from("problems").select("*, profiles(full_name)").eq("id", id).maybeSingle();
  if (!p) notFound();
  const { data: replies } = await supabase.from("problem_replies").select("*").eq("problem_id", id).order("created_at");
  const rs = (replies ?? []) as Row[];
  const urls = await signedUrls(supabase, [p.image_path, ...rs.map((r) => r.image_path)]);
  const act = (action: string, label: string) => (
    <form action={setProblemState}><input type="hidden" name="id" value={id} /><input type="hidden" name="action" value={action} /><button className="btn btn-sm">{label}</button></form>
  );
  return (
    <>
      <div className="mb-2"><Link href="/teacher/problems" className="link text-sm">← Problem Box</Link></div>
      <PageHeader title={p.subject || "Question"} subtitle={<span className="inline-flex items-center gap-2"><Link href={`/teacher/students/${p.student_id}`} className="hover:underline">{p.profiles?.full_name}</Link> · {timeAgo(p.created_at)} <StatusBadge status={p.status} /></span>} />
      <Flash ok={sp.ok} err={sp.err} />
      <article className="card mb-4 space-y-3"><p className="whitespace-pre-wrap text-sm leading-relaxed">{p.body}</p>{p.image_path && urls[p.image_path] ? <a href={urls[p.image_path]} target="_blank" rel="noopener noreferrer"><img src={urls[p.image_path]} alt="Attached problem" className="max-h-80 rounded-lg border border-line" /></a> : null}</article>
      {rs.map((r) => (
        <article key={r.id} className="card mb-3 space-y-3 border-brand/40">
          <div className="text-xs font-semibold uppercase text-muted">Your reply · {timeAgo(r.created_at)}</div>
          <p className="whitespace-pre-wrap text-sm">{r.body}</p>
          {r.image_path && urls[r.image_path] ? <a href={urls[r.image_path]} target="_blank" rel="noopener noreferrer"><img src={urls[r.image_path]} alt="Reply attachment" className="max-h-72 rounded-lg border border-line" /></a> : null}
        </article>
      ))}
      <form action={replyProblem} className="card mt-4 max-w-2xl space-y-4">
        <input type="hidden" name="id" value={id} /><input type="hidden" name="student" value={p.student_id} />
        <Field label={rs.length ? "Add another reply" : "Reply"}><textarea name="body" className="input" rows={4} maxLength={4000} required /></Field>
        <ImageInput name="image" label="Attach a worked solution photo (optional)" />
        <SubmitButton>Send reply</SubmitButton>
      </form>
      <div className="mt-4 flex flex-wrap gap-2">
        {p.status === "answered" ? act("pending", "Mark as pending") : act("answered", "Mark as answered")}
        {p.archived_at ? act("unarchive", "Restore") : act("archive", "Archive")}
      </div>
    </>
  );
}
