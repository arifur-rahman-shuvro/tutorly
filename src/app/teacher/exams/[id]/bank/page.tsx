import Link from "next/link";
import { RichText } from "@/components/rich-text";
import { notFound } from "next/navigation";
import { requireTeacher } from "@/lib/auth";
import { Empty, Field, Flash, PageHeader, Section } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { optionLabel } from "@/lib/labels";
import type { PageProps } from "@/lib/utils";
import { addBankToExam, blueprintToExam } from "../../../bank/actions";

export const metadata = { title: "Add from bank" };

export default async function ExamBankPicker({ params, searchParams }: PageProps<{ id: string }>) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireTeacher();
  const { data: exam } = await supabase.from("exams").select("id, title").eq("id", id).maybeSingle();
  if (!exam) notFound();
  const diff = ["easy", "medium", "hard"].includes(sp.difficulty ?? "") ? sp.difficulty! : "";
  const subject = (sp.subject ?? "").slice(0, 80);
  let q = supabase.from("bank_questions").select("*").order("created_at", { ascending: false }).limit(100);
  if (diff) q = q.eq("difficulty", diff);
  if (subject) q = q.eq("subject", subject);
  const [{ data: rows }, { data: subj }] = await Promise.all([q, supabase.from("bank_questions").select("subject").not("subject", "is", null).limit(2000)]);
  const subjects = [...new Set((subj ?? []).map((s) => s.subject as string))].sort();

  return (
    <>
      <div className="mb-2"><Link href={`/teacher/exams/${id}`} className="link text-sm">← {exam.title}</Link></div>
      <PageHeader title="Add from question bank" subtitle="Questions are added to the end of the exam. If students already attempted it, a new version is created." />
      <Flash ok={sp.ok} err={sp.err} />

      <form action={blueprintToExam} className="card mb-6 space-y-3">
        <h2 className="text-lg font-semibold">Blueprint: pick random questions</h2>
        <input type="hidden" name="exam" value={id} />
        <div className="grid gap-3 sm:grid-cols-5">
          <Field label="Easy"><input name="easy" type="number" min={0} max={100} defaultValue={0} className="input" /></Field>
          <Field label="Medium"><input name="medium" type="number" min={0} max={100} defaultValue={0} className="input" /></Field>
          <Field label="Hard"><input name="hard" type="number" min={0} max={100} defaultValue={0} className="input" /></Field>
          <Field label="Subject (optional)"><select name="subject" className="input"><option value="">Any</option>{subjects.map((s) => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Chapter (optional)"><input name="chapter" className="input" maxLength={120} /></Field>
        </div>
        <SubmitButton>Pick and add</SubmitButton>
      </form>

      <form method="get" className="mb-3 flex flex-wrap items-end gap-2">
        <Field label="Subject"><select name="subject" defaultValue={subject} className="input"><option value="">All</option>{subjects.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Difficulty"><select name="difficulty" defaultValue={diff} className="input"><option value="">All</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></Field>
        <button className="btn">Filter</button>
      </form>

      <Section title="Or choose by hand">
        {(rows ?? []).length === 0 ? <Empty title="No matching questions" action={<Link href="/teacher/bank" className="btn btn-primary">Open the bank</Link>} /> : (
          <form action={addBankToExam} className="space-y-3">
            <input type="hidden" name="exam" value={id} />
            <ul className="card-flat divide-y divide-line">
              {(rows ?? []).map((b: any) => (
                <li key={b.id}>
                  <label className="flex cursor-pointer gap-3 px-4 py-3">
                    <input type="checkbox" name="q" value={b.id} className="mt-1 h-5 w-5 shrink-0 accent-[rgb(var(--brand))]" />
                    <span className="min-w-0 text-sm"><span className="block font-medium"><RichText text={b.body} /></span>
                      <span className="text-xs text-muted">{b.difficulty}{b.subject ? ` · ${b.subject}` : ""}{b.chapter ? ` · ${b.chapter}` : ""} · answer {optionLabel(b.label_style, b.correct)} · {b.marks} mark{Number(b.marks) === 1 ? "" : "s"}</span></span>
                  </label>
                </li>
              ))}
            </ul>
            <SubmitButton>Add ticked questions</SubmitButton>
          </form>
        )}
      </Section>
    </>
  );
}
