import type { SupabaseClient } from "@supabase/supabase-js";

export type FullQuestion = {
  body: string; marks: number; options: string[]; correct: number;
  explanation: string; statements: string[]; labelStyle: "en" | "bn";
};

/** Current-version questions of an exam, with answer keys. Teacher-only (RLS enforces it). */
export async function loadExamQuestions(supabase: SupabaseClient, examId: string) {
  const { data: e } = await supabase.from("exams").select("id, title, subject, topic, duration_minutes, negative_marks, current_version").eq("id", examId).maybeSingle();
  if (!e) return null;
  const { data: v } = await supabase.from("exam_versions").select("id").eq("exam_id", examId).eq("version_no", e.current_version).maybeSingle();
  let questions: FullQuestion[] = [];
  if (v) {
    const { data: qs } = await supabase.from("questions")
      .select("body, marks, position, explanation, statements, label_style, options(id, body, position), question_keys(option_id)")
      .eq("version_id", v.id).order("position");
    questions = ((qs ?? []) as any[]).map((q) => {
      const opts = [...q.options].sort((a: any, b: any) => a.position - b.position);
      const key = Array.isArray(q.question_keys) ? q.question_keys[0]?.option_id : q.question_keys?.option_id;
      return {
        body: q.body, marks: Number(q.marks), options: opts.map((o: any) => o.body),
        correct: Math.max(0, opts.findIndex((o: any) => o.id === key)),
        explanation: q.explanation ?? "", statements: q.statements ?? [], labelStyle: q.label_style === "bn" ? "bn" : "en",
      } as FullQuestion;
    });
  }
  return { exam: e, questions };
}
