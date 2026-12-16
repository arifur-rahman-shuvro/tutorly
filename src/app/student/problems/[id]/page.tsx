import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStudent, type Row } from "@/lib/auth";
import { Flash, PageHeader, StatusBadge } from "@/components/ui";
import { signedUrls } from "@/lib/images";
import { timeAgo } from "@/lib/time";
import type { PageProps } from "@/lib/utils";

export const metadata = { title: "Question" };

export default async function StudentProblem({ params, searchParams }: PageProps<{ id: string }>) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireStudent();
  const { data: p } = await supabase.from("problems").select("*").eq("id", id).maybeSingle();
  if (!p) notFound();
  const { data: replies } = await supabase.from("problem_replies").select("*").eq("problem_id", id).order("created_at");
  const rs = (replies ?? []) as Row[];
  const urls = await signedUrls(supabase, [p.image_path, ...rs.map((r) => r.image_path)]);
  return (
    <>
      <div className="mb-2"><Link href="/student/problems" className="link text-sm">← Problem Box</Link></div>
      <PageHeader title={p.subject || "Your question"} subtitle={<span className="inline-flex items-center gap-2">{timeAgo(p.created_at)} <StatusBadge status={p.status} /></span>} />
      <Flash ok={sp.ok} err={sp.err} />
      <article className="card mb-4 space-y-3"><p className="whitespace-pre-wrap text-sm leading-relaxed">{p.body}</p>{p.image_path && urls[p.image_path] ? <a href={urls[p.image_path]} target="_blank" rel="noopener noreferrer"><img src={urls[p.image_path]} alt="Attached problem" className="max-h-72 rounded-lg border border-line" /></a> : null}</article>
      {rs.length === 0 ? <p className="text-sm text-muted">Waiting for your teacher&apos;s reply.</p> : rs.map((r) => (
        <article key={r.id} className="card mb-3 space-y-3 border-brand/40">
          <div className="text-xs font-semibold uppercase text-muted">Teacher · {timeAgo(r.created_at)}</div>
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{r.body}</p>
          {r.image_path && urls[r.image_path] ? <a href={urls[r.image_path]} target="_blank" rel="noopener noreferrer"><img src={urls[r.image_path]} alt="Teacher's attachment" className="max-h-72 rounded-lg border border-line" /></a> : null}
        </article>
      ))}
    </>
  );
}
