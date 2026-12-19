import { requireTeacher } from "@/lib/auth";
import { RichText } from "@/components/rich-text";
import { Empty, Field, Flash, PageHeader, Section } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/client";
import { PromptMaker } from "@/components/prompt-maker";
import { optionLabel } from "@/lib/labels";
import type { Search } from "@/lib/utils";
import { deleteBankQuestion, importToBank, updateBankMeta, uploadQuestionImage } from "./actions";
import { CopyButton } from "@/components/client";

export const metadata = { title: "Question bank" };
const PAGE = 40;

export default async function BankPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase } = await requireTeacher();
  const page = Math.max(0, Math.floor(Number(sp.page) || 0));
  const diff = ["easy", "medium", "hard"].includes(sp.difficulty ?? "") ? sp.difficulty! : "";
  const subject = (sp.subject ?? "").slice(0, 80);
  const q = (sp.q ?? "").replace(/[%,()]/g, " ").trim().slice(0, 80);

  let query = supabase.from("bank_questions").select("*", { count: "exact" }).order("created_at", { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
  if (diff) query = query.eq("difficulty", diff);
  if (subject) query = query.eq("subject", subject);
  if (q) query = query.ilike("body", `%${q}%`);
  const [{ data: rows, count }, { data: subj }] = await Promise.all([query, supabase.from("bank_questions").select("subject").not("subject", "is", null).limit(2000)]);
  const subjects = [...new Set((subj ?? []).map((s) => s.subject as string))].sort();
  const total = count ?? 0;
  const qs = (p: number) => `?${new URLSearchParams({ ...(diff && { difficulty: diff }), ...(subject && { subject }), ...(q && { q }), page: String(p) })}`;

  return (
    <>
      <PageHeader title="Question bank" subtitle={`${total} question${total === 1 ? "" : "s"}. Exams are built only from this bank. Students can never see this.`} />
      <Flash ok={sp.ok} err={sp.err} />

      <details className="card mb-4" open={total === 0}>
        <summary className="cursor-pointer font-semibold">1. Make an AI prompt</summary>
        <p className="mb-3 mt-1 text-sm text-muted">Fill the form, copy the prompt, paste it in your AI chat with your book pages or photos. It writes the questions as JSON.</p>
        <PromptMaker />
      </details>

      <details className="card mb-6" open={total === 0}>
        <summary className="cursor-pointer font-semibold">2. Add questions (paste the AI&apos;s JSON)</summary>
        <form action={importToBank} className="mt-3 space-y-3">
          <Field label="Questions JSON" hint="Works with the prompt above (Learivo format). Details inside the JSON (subject, chapter, difficulty, tags) are used; the boxes below fill in anything missing."><textarea name="json" rows={6} className="input font-mono text-xs" required placeholder='[{"type":"sba","stem":"…","options":[{"text":"…","correct":true},{"text":"…","correct":false}]}]' /></Field>
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Subject"><input name="subject" className="input" maxLength={80} /></Field>
            <Field label="Chapter"><input name="chapter" className="input" maxLength={120} /></Field>
            <Field label="Difficulty"><select name="difficulty" className="input" defaultValue="medium"><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></Field>
            <Field label="Tags (comma separated)"><input name="tags" className="input" /></Field>
          </div>
          <SubmitButton>Add to bank</SubmitButton>
        </form>
      </details>

      <details className="card mb-6" open={!!sp.img}>
        <summary className="cursor-pointer font-semibold">3. Figures and math (optional)</summary>
        <p className="mb-3 mt-1 text-sm text-muted">
          Upload a diagram, then paste the line below into any question, option or explanation (in the JSON, before importing). For equations put them between dollar signs, for example <code>{"$x^2 + y^2 = z^2$"}</code> or <code>{"$\\frac{a}{b}$"}</code>. Write <code>{"\\$"}</code> for a real dollar sign.
        </p>
        <form action={uploadQuestionImage} className="flex flex-wrap items-end gap-2">
          <Field label="Image (PNG, JPG, WebP, GIF, max 2 MB)"><input type="file" name="image" accept="image/png,image/jpeg,image/webp,image/gif" className="input" required /></Field>
          <SubmitButton pendingText="Uploading…">Upload</SubmitButton>
        </form>
        {sp.img ? (
          <div className="mt-3 rounded-xl border border-line bg-sunken p-3 text-sm">
            <div className="mb-1 font-medium">Uploaded. Paste this where the figure should appear:</div>
            <code className="block break-all">{sp.img}</code>
            <div className="mt-2"><CopyButton text={sp.img} label="Copy" /></div>
          </div>
        ) : null}
      </details>

      <form method="get" className="mb-4 flex flex-wrap items-end gap-2">
        <Field label="Search"><input name="q" defaultValue={q} className="input" /></Field>
        <Field label="Subject"><select name="subject" defaultValue={subject} className="input"><option value="">All</option>{subjects.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Difficulty"><select name="difficulty" defaultValue={diff} className="input"><option value="">All</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></Field>
        <button className="btn">Filter</button>
      </form>

      <Section title="Questions">
        {(rows ?? []).length === 0 ? <Empty title="The bank is empty" hint="Make a prompt and paste the AI's JSON above." /> : (
          <div className="space-y-3">
            {(rows ?? []).map((b: any) => (
              <article key={b.id} className="card space-y-2">
                <p className="font-medium"><RichText text={b.body} /></p>
                {b.statements?.length ? <ul className="ml-4 text-sm">{b.statements.map((s: string, i: number) => <li key={i}>{["i", "ii", "iii", "iv", "v", "vi", "vii", "viii"][i]}. {s}</li>)}</ul> : null}
                <ul className="grid gap-x-4 text-sm sm:grid-cols-2">
                  {b.options.map((o: string, i: number) => <li key={i} className={i === b.correct ? "font-semibold text-emerald-700 dark:text-emerald-400" : ""}>{optionLabel(b.label_style, i)}. {o}</li>)}
                </ul>
                {b.explanation ? <p className="text-xs text-muted">Explanation: {b.explanation}</p> : null}
                <form action={updateBankMeta} className="flex flex-wrap items-end gap-2 border-t border-line pt-2">
                  <input type="hidden" name="id" value={b.id} />
                  <select name="difficulty" defaultValue={b.difficulty} className="input h-9 w-28 py-0 text-sm" aria-label="Difficulty"><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select>
                  <input name="subject" defaultValue={b.subject ?? ""} placeholder="Subject" className="input h-9 w-32 text-sm" maxLength={80} aria-label="Subject" />
                  <input name="chapter" defaultValue={b.chapter ?? ""} placeholder="Chapter" className="input h-9 w-36 text-sm" maxLength={120} aria-label="Chapter" />
                  <input name="tags" defaultValue={(b.tags ?? []).join(", ")} placeholder="Tags" className="input h-9 w-32 text-sm" aria-label="Tags" />
                  <button className="btn btn-sm">Save</button>
                </form>
                <form action={deleteBankQuestion}><input type="hidden" name="id" value={b.id} /><ConfirmButton message="Remove this question from the bank?" className="btn-ghost">Remove</ConfirmButton></form>
              </article>
            ))}
          </div>
        )}
        <div className="mt-4 flex justify-between text-sm">
          {page > 0 ? <a className="btn btn-sm" href={qs(page - 1)}>← Newer</a> : <span />}
          {(page + 1) * PAGE < total ? <a className="btn btn-sm" href={qs(page + 1)}>Older →</a> : null}
        </div>
      </Section>
    </>
  );
}
