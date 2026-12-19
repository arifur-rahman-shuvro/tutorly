import Link from "next/link";
import { RichText } from "@/components/rich-text";
import { notFound } from "next/navigation";
import { requireTeacher } from "@/lib/auth";
import { loadExamQuestions } from "@/lib/exam-questions";
import { optionLabel, romanLabel } from "@/lib/labels";
import { PrintButton } from "@/components/client";
import type { PageProps } from "@/lib/utils";

export const metadata = { title: "Print paper" };

export default async function PrintPaper({ params, searchParams }: PageProps<{ id: string }>) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase } = await requireTeacher();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await loadExamQuestions(supabase, id);
  if (!data) notFound();
  const { exam, questions } = data;
  const withKey = sp.key === "1";
  const total = questions.reduce((s, q) => s + q.marks, 0);

  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <Link href={`/teacher/exams/${id}`} className="btn btn-ghost btn-sm">← Back</Link>
        <Link href={`/teacher/exams/${id}/print${withKey ? "" : "?key=1"}`} className="btn btn-ghost btn-sm">{withKey ? "Hide answer key" : "Show answer key"}</Link>
        <PrintButton />
      </div>
      <article className="mx-auto max-w-3xl rounded-xl bg-white p-6 text-black print:p-0">
        <h1 className="text-center text-xl font-bold">{exam.title}</h1>
        <p className="mt-1 text-center text-sm">
          {[exam.subject, exam.topic].filter(Boolean).join(" · ")}
          {exam.duration_minutes ? ` · Time: ${exam.duration_minutes} min` : ""} · Marks: {total}
          {Number(exam.negative_marks) > 0 ? ` · Negative: ${exam.negative_marks}` : ""}
        </p>
        <p className="mt-1 text-sm">Name: ____________________ &nbsp; Roll: ________ &nbsp; Date: ________</p>
        <hr className="my-3 border-black/40" />
        <ol className="space-y-4">
          {questions.map((q, i) => (
            <li key={i} className="break-inside-avoid text-[15px] leading-relaxed">
              <p><b>{i + 1}.</b> <RichText text={q.body} /> <span className="text-xs">[{q.marks}]</span></p>
              {q.statements.length > 0 && (
                <ul className="ml-6 mt-1">{q.statements.map((s, k) => <li key={k}>{romanLabel(k)}. <RichText text={s} /></li>)}</ul>
              )}
              <ul className="ml-6 mt-1 grid gap-x-6 sm:grid-cols-2">
                {q.options.map((o, k) => (
                  <li key={k} className={withKey && k === q.correct ? "font-bold underline" : ""}>{optionLabel(q.labelStyle, k)}. <RichText text={o} /></li>
                ))}
              </ul>
              {withKey && q.explanation && <p className="ml-6 mt-1 text-sm italic">Explanation: {q.explanation}</p>}
            </li>
          ))}
        </ol>
      </article>
    </div>
  );
}
