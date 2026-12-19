import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeacher } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { AnswerSheet } from "@/components/answer-sheet";
import { waLink } from "@/lib/whatsapp";
import { MessageCircle } from "lucide-react";
import type { PageProps } from "@/lib/utils";

export const metadata = { title: "Answer sheet" };

export default async function TeacherAttempt({ params }: PageProps<{ id: string; attemptId: string }>) {
  const { id, attemptId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(attemptId)) notFound();
  const { supabase } = await requireTeacher();
  const { data: review, error } = await supabase.rpc("get_attempt_review", { p_attempt: attemptId });
  if (error || !review) notFound();
  const { data: who } = review.student?.id ? await supabase.from("profiles").select("guardian_phone, phone").eq("id", review.student.id).maybeSingle() : { data: null };
  const a = review.attempt;
  const msg = a?.score != null && a?.total_marks ? `${review.student?.name} scored ${Number(a.score)}/${Number(a.total_marks)} (${Math.max(0, Math.round((Number(a.score) / Number(a.total_marks)) * 100))}%) in ${review.exam.title}.` : null;
  return (
    <>
      <div className="mb-2"><Link href={`/teacher/exams/${id}/results`} className="link text-sm">← Results</Link></div>
      <PageHeader actions={msg ? <a className="btn btn-sm" target="_blank" rel="noopener noreferrer" href={waLink(msg, who?.guardian_phone || who?.phone)}><MessageCircle size={14} aria-hidden /> Send result on WhatsApp</a> : undefined} title={review.student?.name ?? "Answer sheet"} subtitle={<>{review.exam.title} · <Link href={`/teacher/students/${review.student?.id}`} className="link">student profile</Link></>} />
      <AnswerSheet review={review} />
    </>
  );
}
