import Link from "next/link";
import { requireTeacher } from "@/lib/auth";
import { Field, Flash, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { groupsWithCounts } from "@/lib/data";
import type { Search } from "@/lib/utils";
import { createStudent } from "../actions";

export const metadata = { title: "Add student" };

export default async function NewStudent({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase } = await requireTeacher();
  const groups = await groupsWithCounts(supabase);
  return (
    <>
      <PageHeader title="Add student" subtitle="A Student ID is generated for you. A password is generated too unless you type one." />
      <Flash ok={sp.ok} err={sp.err} />
      <form action={createStudent} className="card max-w-xl space-y-4">
        <Field label="Full name"><input name="name" className="input" required minLength={2} maxLength={120} autoFocus /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Student phone" hint="Required. Used to verify the student if they forget their password."><input name="phone" className="input" inputMode="tel" autoComplete="off" maxLength={40} required placeholder="01712345678" /></Field>
          <Field label="Recovery email (optional)" hint="Lets the student reset a forgotten password with a code sent here."><input name="email" type="email" className="input" autoComplete="off" maxLength={200} /></Field>
          <Field label="Guardian contact (optional)"><input name="guardian" className="input" inputMode="tel" maxLength={40} /></Field>
        </div>
        <Field label="Password (optional)" hint="Leave empty for a random, easy-to-read password."><input name="password" className="input" autoComplete="off" minLength={6} maxLength={100} /></Field>
        {groups.length > 0 && (
          <fieldset>
            <legend className="label">Groups</legend>
            <div className="flex flex-wrap gap-2">
              {groups.map((g) => (
                <label key={g.id} className="flex min-h-[38px] items-center gap-2 rounded-lg border border-line px-3 text-sm">
                  <input type="checkbox" name="groups" value={g.id} className="h-4 w-4 accent-[rgb(var(--brand))]" />{g.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div className="flex gap-2">
          <SubmitButton pendingText="Creating…">Create student</SubmitButton>
          <Link href="/teacher/students" className="btn">Cancel</Link>
        </div>
      </form>
    </>
  );
}
