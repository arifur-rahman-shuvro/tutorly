import Link from "next/link";
import { requireStudent } from "@/lib/auth";
import { Empty, Flash, PageHeader } from "@/components/ui";
import { MonthGrid, shiftMonth } from "@/components/month-grid";
import { fmtDate, todayDhaka } from "@/lib/time";
import type { Search } from "@/lib/utils";

export const metadata = { title: "Lecture calendar" };

export default async function StudentCalendar({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase } = await requireStudent();
  const today = todayDhaka();
  const month = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : today.slice(0, 7);
  const { data } = await supabase.from("lecture_sessions").select("*, groups(name)").order("lecture_date", { ascending: false }).limit(500);
  const all = data ?? [];
  if (all.length === 0) return <><PageHeader title="Lecture calendar" /><Empty title="No lectures recorded yet" hint="Days your group had a lecture will show here." /></>;
  const inMonth = all.filter((l) => l.lecture_date.startsWith(month));
  return (
    <>
      <PageHeader title="Lecture calendar" />
      <Flash ok={sp.ok} err={sp.err} />
      <div className="mb-3 flex items-center justify-between">
        <Link href={`/student/calendar?month=${shiftMonth(month, -1)}`} className="btn btn-sm">← Prev</Link>
        <h2 className="font-semibold">{new Date(month + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}</h2>
        <Link href={`/student/calendar?month=${shiftMonth(month, 1)}`} className="btn btn-sm">Next →</Link>
      </div>
      <MonthGrid month={month} lectures={all} today={today} />
      <ul className="card-flat mt-4 divide-y divide-line text-sm">
        {inMonth.length === 0 ? <li className="px-4 py-3 text-muted">No lectures this month.</li> : inMonth.map((l) => <li key={l.id} className="px-4 py-2.5"><span className="font-medium">{fmtDate(l.lecture_date + "T00:00:00+06:00")}</span> · {l.groups?.name}{l.topic ? ` · ${l.topic}` : ""}{l.note ? <div className="text-muted">{l.note}</div> : null}</li>)}
      </ul>
    </>
  );
}
