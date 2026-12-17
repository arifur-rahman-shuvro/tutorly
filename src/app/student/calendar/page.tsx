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
  if (all.length === 0) return <><PageHeader title="Class calendar" /><Empty title="No classes yet" hint="Your batch classes will show here." /></>;
  const { data: sums } = await supabase.from("session_summaries").select("session_id, body").in("session_id", all.map((l) => l.id).slice(0, 300));
  const summaries = new Map((sums ?? []).map((x) => [x.session_id, x.body]));
  const inMonth = all.filter((l) => l.lecture_date.startsWith(month));
  return (
    <>
      <PageHeader title="Class calendar" />
      <Flash ok={sp.ok} err={sp.err} />
      <div className="mb-3 flex items-center justify-between">
        <Link href={`/student/calendar?month=${shiftMonth(month, -1)}`} className="btn btn-sm">← Prev</Link>
        <h2 className="font-semibold">{new Date(month + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}</h2>
        <Link href={`/student/calendar?month=${shiftMonth(month, 1)}`} className="btn btn-sm">Next →</Link>
      </div>
      <MonthGrid month={month} lectures={all} today={today} />
      <ul className="card-flat mt-4 divide-y divide-line text-sm">
        {inMonth.length === 0 ? <li className="px-4 py-3 text-muted">No classes this month.</li> : inMonth.map((l) => <li key={l.id} className="px-4 py-2.5"><span className="font-medium">{fmtDate(l.lecture_date + "T00:00:00+06:00")}</span> · {l.groups?.name}{l.topic ? ` · ${l.topic}` : ""}{l.start_time ? ` · ${l.start_time.slice(0, 5)}` : ""}{l.status === "cancelled" ? <span className="badge ml-2">Cancelled{l.cancel_reason ? `: ${l.cancel_reason}` : ""}</span> : l.status === "scheduled" ? <span className="badge badge-warn ml-2">Upcoming</span> : l.status === "makeup" ? <span className="badge badge-warn ml-2">Makeup</span> : null}{l.note ? <div className="text-muted">{l.note}</div> : null}{summaries.get(l.id) ? <div className="mt-1 rounded-lg bg-sunken p-2 text-muted"><b className="text-fg">Summary:</b> {summaries.get(l.id)}</div> : null}</li>)}
      </ul>
    </>
  );
}
