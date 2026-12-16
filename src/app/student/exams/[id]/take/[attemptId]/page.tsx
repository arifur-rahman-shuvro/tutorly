import { notFound, redirect } from "next/navigation";
import { requireStudent } from "@/lib/auth";
import { ExamRunner } from "@/components/exam-runner";
import type { PageProps } from "@/lib/utils";
import { submitExam } from "../../../actions";

export const metadata = { title: "Exam" };
export const dynamic = "force-dynamic";

export default async function TakeExam({ params }: PageProps<{ id: string; attemptId: string }>) {
  const { id, attemptId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(attemptId)) notFound();
  const { supabase } = await requireStudent();
  const { data: paper, error } = await supabase.rpc("get_attempt_paper", { p_attempt: attemptId });
  if (error || !paper) notFound();
  // Already finished (submitted, or the timer ran out while away): go to the result.
  if (paper.attempt.status !== "in_progress" || paper.attempt.exam_id !== id) redirect(`/student/exams/${id}/result/${attemptId}`);

  return (
    <ExamRunner
      attemptId={attemptId} examId={id} title={paper.exam.title}
      deadline={paper.attempt.deadline_at} serverNow={new Date().toISOString()}
      questions={paper.questions} submitAction={submitExam}
    />
  );
}
