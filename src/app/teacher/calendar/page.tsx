import Link from "next/link";
import { requireTeacher } from "@/lib/auth";
import { Empty, Field, Flash, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { MonthGrid, shiftMonth } from "@/components/month-grid";
import { todayDhaka } from "@/lib/time";
import type { Search } from "@/lib/utils";
import { removeLecture, saveLecture } from "./actions";

export const metadata = { title: "Lecture calendar" };

export default async function TeacherCalendar({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase } = await requireTeacher();
  const today = todayDhaka();
  const month = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : today.slice(0, 7);
  const { data: groups } = await supabase.from("groups").select("id, name").is("archived_at", null).order("name");
  const gs = groups ?? [];
  if (gs.length === 0) return <><PageHeader title="Lecture calendar" /><Empty title="Create a batch first" hint="Classes are recorded per batch." action={<Link href="/teacher/groups" className="btn btn-primary">Go to batches</Link>} /></>;
  const group = gs.find((g) => g.id === sp.group) ?? gs[0];
  const selected = typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today;
  const { data: all } = await supabase.from("lecture_sessions").select("*").eq("group_id", group.id).order("lecture_date");
  const lectures = all ?? [];
  const inMonth = lectures.filter((l) => l.lecture_date.startsWith(month) && (l.status === "held" || l.status === "makeup"));
  const inYear = lectures.filter((l) => l.lecture_date.startsWith(month.slice(0, 4)) && (l.status === "held" || l.status === "makeup"));
  const existing = lectures.find((l) => l.lecture_date === selected);
  const q = (m: string) => `/teacher/calendar?group=${group.id}&month=${m}`;
  return (
    <>
      <PageHeader title="Lecture calendar" subtitle="Plan, hold, cancel or make up classes for each batch." />
      <Flash ok={sp.ok} err={sp.err} />
      <form className="mb-4 flex flex-wrap items-end gap-2" method="get">
        <Field label="Batch"><select name="group" defaultValue={group.id} className="input">{gs.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
        <input type="hidden" name="month" value={month} />
        <button className="btn">Show</button>
      </form>
      <div className="mb-3 flex items-center justify-between">
        <Link href={q(shiftMonth(month, -1))} className="btn btn-sm">← Prev</Link>
        <h2 className="font-semibold">{new Date(month + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}</h2>
        <Link href={q(shiftMonth(month, 1))} className="btn btn-sm">Next →</Link>
      </div>
      <div className="mb-4 flex flex-wrap gap-2 text-sm"><span className="badge">This month: {inMonth.length}</span><span className="badge">This year: {inYear.length}</span><span className="badge">Total held: {lectures.filter((l) => l.status === "held" || l.status === "makeup").length}</span></div>
      <MonthGrid month={month} lectures={lectures} today={today} selected={selected} href={(d) => `/teacher/calendar?group=${group.id}&month=${month}&date=${d}`} />
      <form action={saveLecture} className="card mt-6 max-w-xl space-y-3">
        <h2 className="font-semibold">{existing ? "Class on" : "Add a class on"} {selected}</h2>
        <input type="hidden" name="group" value={group.id} /><input type="hidden" name="date" value={selected} />
        <Field label="Status">
          <select name="status" defaultValue={existing?.status ?? (selected > today ? "scheduled" : "held")} className="input">
            <option value="held">Held</option><option value="scheduled">Scheduled (upcoming)</option>
            <option value="makeup">Makeup class</option><option value="cancelled">Cancelled</option>
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Start time"><input type="time" name="start_time" defaultValue={existing?.start_time?.slice(0, 5) ?? ""} className="input" /></Field>
          <Field label="Duration (min)"><input type="number" name="duration_min" min={5} max={600} defaultValue={existing?.duration_min ?? ""} className="input" /></Field>
        </div>
        <Field label="Topic covered"><input name="topic" defaultValue={existing?.topic ?? ""} className="input" maxLength={160} /></Field>
        <Field label="Note (optional)"><textarea name="note" defaultValue={existing?.note ?? ""} className="input" rows={2} maxLength={1000} /></Field>
        <Field label="If cancelled, reason"><input name="cancel_reason" defaultValue={existing?.cancel_reason ?? ""} className="input" maxLength={200} /></Field>
        <div className="flex flex-wrap gap-2">
          <SubmitButton>{existing ? "Save changes" : "Save class"}</SubmitButton>
          {existing && <Link href={`/teacher/sessions/${existing.id}`} className="btn">Attendance and summary</Link>}
        </div>
      </form>
      {existing && <form action={removeLecture} className="mt-2"><input type="hidden" name="group" value={group.id} /><input type="hidden" name="date" value={selected} /><button className="btn btn-sm">Remove this lecture</button></form>}
    </>
  );
}
