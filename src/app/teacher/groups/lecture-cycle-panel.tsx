import { Empty, Field, Section } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { fmtDate, fmtDateTime } from "@/lib/time";
import { taka } from "@/lib/utils";
import { completeBatchLecture, createBatchLecture } from "./lecture-actions";

type Props = {
  groupId: string;
  archived: boolean;
  lectures: number;
  cycleNumber: number;
  sessions: any[];
  cycles: any[];
  dues: any[];
  activeStudentIds: string[];
};

export function LectureCyclePanel({ groupId, archived, lectures, cycleNumber, sessions, cycles, dues, activeStudentIds }: Props) {
  const activeIds = new Set(activeStudentIds);
  const outstanding = dues.filter((row) => activeIds.has(row.student_id)).reduce((sum, row) => sum + Math.max(0, Number(row.outstanding)), 0);
  const pct = Math.round((lectures / 12) * 100);
  return (
    <Section title="Lecture fee cycle">
      <div className="card space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-sm text-muted">Current cycle · Cycle {cycleNumber}</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{lectures} <span className="text-base font-medium text-muted">/ 12 lectures</span></div>
          </div>
          <div className="text-right">
            <div className="text-xs text-muted">Outstanding across active fee accounts</div>
            <div className={`text-lg font-semibold ${outstanding > 0 ? "text-bad" : ""}`}>{taka(outstanding)}</div>
          </div>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-label="Current fee cycle progress" aria-valuenow={lectures} aria-valuemin={0} aria-valuemax={12}>
          <div className="h-full rounded-full bg-[rgb(var(--brand))] transition-all" style={{ width: `${pct}%` }} />
        </div>
        <p className="text-xs text-muted">Only a completed batch lecture counts. Attendance does not change this counter. On lecture 12, charges are generated for every active student and the next cycle starts at 0/12.</p>
        {!archived ? (
          <form action={createBatchLecture} className="grid gap-2 border-t border-line pt-3 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end">
            <input type="hidden" name="group" value={groupId} />
            <Field label="Lecture date"><input name="date" type="date" required className="input" defaultValue={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" })} /></Field>
            <Field label="Topic (optional)"><input name="topic" maxLength={200} className="input" placeholder="e.g. Chapter 4 · Motion" /></Field>
            <SubmitButton>Add lecture</SubmitButton>
          </form>
        ) : null}
      </div>

      <div className="mt-3">
        <h3 className="mb-2 text-sm font-semibold">Batch lectures</h3>
        {sessions.length === 0 ? <Empty title="No lectures scheduled" hint="Add a lecture above. Mark it done after the class takes place." /> : (
          <ul className="card-flat divide-y divide-line">
            {sessions.map((session) => (
              <li key={session.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{fmtDate(session.lecture_date + "T00:00:00+06:00")}</div>
                  <div className="text-xs text-muted">{session.topic || "Class lecture"} · {session.status}</div>
                  {session.completed_at ? <div className="mt-1 text-xs text-muted">Completed {fmtDateTime(session.completed_at)}</div> : null}
                </div>
                {session.completed_at ? <span className="badge">Lecture counted</span> : !archived && session.status !== "cancelled" ? (
                  <form action={completeBatchLecture}>
                    <input type="hidden" name="group" value={groupId} />
                    <input type="hidden" name="session" value={session.id} />
                    <SubmitButton>Lecture Done</SubmitButton>
                  </form>
                ) : <span className="text-xs text-muted">Not countable</span>}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-4">
        <h3 className="mb-2 text-sm font-semibold">Completed fee cycles</h3>
        {cycles.length === 0 ? <Empty title="No completed fee cycles yet" hint="A fee cycle is recorded after 12 completed lectures." /> : (
          <ul className="card-flat divide-y divide-line text-sm">
            {cycles.map((cycle) => (
              <li key={cycle.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div><b>Cycle {cycle.cycle_number}</b><div className="text-xs text-muted">{fmtDateTime(cycle.completed_at)} · {cycle.lecture_count} lectures · {cycle.students_charged} students</div></div>
                <b>{taka(cycle.total_charge)} generated</b>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Section>
  );
}
