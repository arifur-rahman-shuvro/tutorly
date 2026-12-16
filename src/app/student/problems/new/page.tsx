import Link from "next/link";
import { requireStudent } from "@/lib/auth";
import { Field, Flash, PageHeader } from "@/components/ui";
import { ImageInput, SubmitButton } from "@/components/client";
import type { Search } from "@/lib/utils";
import { askProblem } from "../actions";

export const metadata = { title: "Ask a question" };

export default async function NewProblem({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  await requireStudent();
  return (
    <>
      <div className="mb-2"><Link href="/student/problems" className="link text-sm">← Problem Box</Link></div>
      <PageHeader title="Ask a question" />
      <Flash ok={sp.ok} err={sp.err} />
      <form action={askProblem} className="card max-w-2xl space-y-4">
        <Field label="Subject (optional)"><input name="subject" className="input" maxLength={80} /></Field>
        <Field label="Your question"><textarea name="body" className="input" rows={5} maxLength={4000} required /></Field>
        <ImageInput name="image" label="Photo of the problem (optional)" />
        <SubmitButton>Send to teacher</SubmitButton>
      </form>
    </>
  );
}
