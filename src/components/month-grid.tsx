import Link from "next/link";
import type { Row } from "@/lib/auth";

/** Monday-first month grid. `lectures` are rows with lecture_date; `href` builds a link for a day (teacher only). */
export function MonthGrid({ month, lectures, today, selected, href }: { month: string; lectures: Row[]; today: string; selected?: string; href?: (date: string) => string }) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7;
  const byDate = new Map<string, Row[]>();
  for (const l of lectures) byDate.set(l.lecture_date, [...(byDate.get(l.lecture_date) ?? []), l]);
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  while (cells.length % 7) cells.push(null);
  return (
    <div role="grid" aria-label={`Lectures in ${month}`} className="card-flat overflow-hidden">
      <div className="grid grid-cols-7 border-b border-line bg-sunken text-center text-xs font-semibold text-muted">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="py-2">{d}</div>)}</div>
      <div className="grid grid-cols-7">
        {cells.map((d, i) => {
          if (!d) return <div key={i} className="min-h-[56px] border-b border-r border-line bg-sunken/40 sm:min-h-[72px]" />;
          const ls = byDate.get(d) ?? [];
          const inner = (
            <>
              <span className={`text-xs ${d === today ? "rounded-full bg-[rgb(var(--brand))] px-1.5 py-0.5 font-bold text-white" : "text-muted"}`}>{Number(d.slice(8))}</span>
              {ls.length > 0 && <span className="mt-1 block truncate rounded bg-[rgb(var(--brand))]/15 px-1 text-[11px] font-medium text-[rgb(var(--brand))]">{ls[0].topic || "Lecture"}</span>}
            </>
          );
          const cls = `block min-h-[56px] border-b border-r border-line p-1.5 sm:min-h-[72px] ${d === selected ? "bg-sunken" : ""}`;
          return href ? <Link key={d} href={href(d)} className={`${cls} hover:bg-sunken`} role="gridcell" aria-label={`${d}${ls.length ? ", lecture held" : ""}`}>{inner}</Link> : <div key={d} className={cls} role="gridcell">{inner}</div>;
        })}
      </div>
    </div>
  );
}

export function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return d.toISOString().slice(0, 7);
}
