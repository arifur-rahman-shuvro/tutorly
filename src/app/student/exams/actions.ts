"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStudent } from "@/lib/auth";
import { flash, friendly } from "@/lib/flash";

const UUID = z.string().uuid();

export async function startExam(formData: FormData) {
  const { supabase } = await requireStudent();
  const examId = UUID.parse(formData.get("exam"));
  const { data, error } = await supabase.rpc("start_attempt", { p_exam: examId });
  if (error) flash(`/student/exams/${examId}`, "err", friendly(error));
  redirect(`/student/exams/${examId}/take/${data}`);
}

/** Called on every answer choice. The database rejects anything after the deadline. */
export async function saveAnswerAction(attemptId: string, questionId: string, optionId: string | null): Promise<"ok" | "time_up" | "error"> {
  const ids = z.object({ a: UUID, q: UUID, o: UUID.nullable() }).safeParse({ a: attemptId, q: questionId, o: optionId });
  if (!ids.success) return "error";
  const { supabase } = await requireStudent();
  const { data, error } = await supabase.rpc("save_answer", { p_attempt: ids.data.a, p_question: ids.data.q, p_option: ids.data.o });
  if (error) return "error";
  return data === "time_up" ? "time_up" : "ok";
}

export async function submitExam(formData: FormData) {
  const { supabase } = await requireStudent();
  const examId = UUID.parse(formData.get("exam"));
  const attemptId = UUID.parse(formData.get("attempt"));
  const { error } = await supabase.rpc("submit_attempt", { p_attempt: attemptId });
  if (error) flash(`/student/exams/${examId}`, "err", friendly(error));
  redirect(`/student/exams/${examId}/result/${attemptId}`);
}
