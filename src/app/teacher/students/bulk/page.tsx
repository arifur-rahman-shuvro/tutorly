import Link from "next/link";
import { requireTeacher } from "@/lib/auth";
import { Flash, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { groupsWithCounts } from "@/lib/data";
import type { Search } from "@/lib/utils";
import { createStudentsBulk } from "../actions";

export const metadata = { title: "Add many students" };

export default async function BulkStudents({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase } = await requireTeacher();
  const groups = await groupsWithCounts(supabase);
  return (
    <>
      <PageHeader title="Add many students" subtitle="Paste one student per line. IDs and passwords are generated, then shown on a sheet you can print." />
      <Flash ok={sp.ok} err={sp.err} />
      <form action={createStudentsBulk} className="card max-w-xl space-y-4">
        <div>
          <label className="label" htmlFor="names">Students (up to 10 at a time)</label>
          <textarea id="names" name="names" className="input font-mono text-sm" rows={10} required
            placeholder={"Rahim Uddin, 01612345678\nSadia Akter, 01712345678\nTanvir Hasan, 01812345678, 01912345678"} />
          <p className="hint">Format: Name, phone (required), guardian phone (optional).</p>
        </div>
        {groups.length > 0 && (
          <fieldset>
            <legend className="label">Add all of them to</legend>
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
          <SubmitButton pendingText="Creating…">Create students</SubmitButton>
          <Link href="/teacher/students" className="btn">Cancel</Link>
        </div>
      </form>
    </>
  );
}
