import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireStudent } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { AnswerSheet } from "@/components/answer-sheet";
import type { PageProps } from "@/lib/utils";

export const metadata = { title: "Result" };
export const dynamic = "force-dynamic";

export default async function StudentResult({ params }: PageProps<{ id: string; attemptId: string }>) {
  const { id, attemptId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(attemptId)) notFound();
  const { supabase } = await requireStudent();
  const { data: review, error } = await supabase.rpc("get_attempt_review", { p_attempt: attemptId });
  if (error || !review) notFound();
  if (review.attempt.status === "in_progress") redirect(`/student/exams/${id}/take/${attemptId}`);

  return (
    <>
      <div className="mb-2"><Link href={`/student/exams/${id}`} className="link text-sm">← {review.exam.title}</Link></div>
      <PageHeader title={review.attempt.mode === "practice" ? "Practice result" : "Your result"} subtitle={review.exam.title} />
      {review.level === "none" ? (
        <div className="card">
          <p className="font-medium">Your answers were submitted.</p>
          <p className="mt-1 text-sm text-muted">Your teacher has not made the result visible yet. It may appear after the exam window closes.</p>
        </div>
      ) : <AnswerSheet review={review} />}
      {review.attempt.mode === "practice" && <p className="mt-4 text-sm text-muted">This was a practice attempt. It does not change the leaderboard or your official result.</p>}
    </>
  );
}
