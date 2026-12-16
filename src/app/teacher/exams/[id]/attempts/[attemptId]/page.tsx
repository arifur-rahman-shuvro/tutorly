import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeacher } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { AnswerSheet } from "@/components/answer-sheet";
import type { PageProps } from "@/lib/utils";

export const metadata = { title: "Answer sheet" };

export default async function TeacherAttempt({ params }: PageProps<{ id: string; attemptId: string }>) {
  const { id, attemptId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(attemptId)) notFound();
  const { supabase } = await requireTeacher();
  const { data: review, error } = await supabase.rpc("get_attempt_review", { p_attempt: attemptId });
  if (error || !review) notFound();
  return (
    <>
      <div className="mb-2"><Link href={`/teacher/exams/${id}/results`} className="link text-sm">← Results</Link></div>
      <PageHeader title={review.student?.name ?? "Answer sheet"} subtitle={<>{review.exam.title} · <Link href={`/teacher/students/${review.student?.id}`} className="link">student profile</Link></>} />
      <AnswerSheet review={review} />
    </>
  );
}
