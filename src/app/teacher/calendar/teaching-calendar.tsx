"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { countInMonth, countInYear, monthCells, shiftMonth } from "@/lib/teaching";
import { setTeachingDay } from "./actions";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function TeachingCalendar({ year, initialMonth, today, initialDays }: { year: string; initialMonth: string; today: string; initialDays: string[] }) {
  const router = useRouter();
  const month = initialMonth;
  const [days, setDays] = useState<Set<string>>(new Set(initialDays));
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const busy = useRef<Set<string>>(new Set());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const [y, m] = month.split("-").map(Number);
  const cells = monthCells(month);
  const monthCount = countInMonth(days, month);
  const yearCount = countInYear(days, year);
  const years = Array.from({ length: 8 }, (_, i) => Number(today.slice(0, 4)) - 5 + i);
  if (!years.includes(y)) years.push(y);
  years.sort((a, b) => a - b);

  const go = (mo: string) => router.push(`/teacher/calendar?month=${mo}`);
  const say = (text: string, bad = false) => {
    setMsg({ text, bad });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), 2200);
  };

  async function toggle(date: string) {
    if (busy.current.has(date)) return;
    busy.current.add(date);
    const was = days.has(date);
    setDays((s) => { const n = new Set(s); was ? n.delete(date) : n.add(date); return n; });
    const label = new Date(date + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
    try {
      const r = await setTeachingDay(date, !was);
      if (!r.ok) throw new Error(r.error);
      say(was ? `${label} unmarked` : `${label} marked as a teaching day`);
    } catch {
      setDays((s) => { const n = new Set(s); was ? n.add(date) : n.delete(date); return n; });
      say("Could not save. Check your connection and try again.", true);
    } finally {
      busy.current.delete(date);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 grid grid-cols-2 gap-3">
        <div className="card">
          <div className="text-xs font-medium text-muted">{MONTHS[m - 1]} {y}</div>
          <div className="mt-1 text-3xl font-semibold tabular-nums text-brand" aria-live="polite">{monthCount} <span className="text-base font-medium text-muted">{monthCount === 1 ? "day" : "days"}</span></div>
        </div>
        <div className="card">
          <div className="text-xs font-medium text-muted">Total in {year}</div>
          <div className="mt-1 text-3xl font-semibold tabular-nums">{yearCount} <span className="text-base font-medium text-muted">{yearCount === 1 ? "day" : "days"}</span></div>
        </div>
      </div>

      <div className="glass overflow-hidden rounded-3xl p-3 shadow-pop sm:p-5">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Link href={`/teacher/calendar?month=${shiftMonth(month, -1)}`} className="btn btn-icon btn-sm" aria-label="Previous month" scroll={false}><ChevronLeft size={18} /></Link>
          <div className="flex flex-1 items-center justify-center gap-2">
            <select aria-label="Month" className="input !min-h-[38px] !w-auto font-semibold" value={m} onChange={(e) => go(`${y}-${String(e.target.value).padStart(2, "0")}`)}>
              {MONTHS.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
            </select>
            <select aria-label="Year" className="input !min-h-[38px] !w-auto font-semibold" value={y} onChange={(e) => go(`${e.target.value}-${String(m).padStart(2, "0")}`)}>
              {years.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
          <Link href={`/teacher/calendar?month=${shiftMonth(month, 1)}`} className="btn btn-icon btn-sm" aria-label="Next month" scroll={false}><ChevronRight size={18} /></Link>
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold uppercase tracking-wider text-muted sm:gap-2" aria-hidden>
          {WEEK.map((d) => <div key={d} className="py-1">{d}</div>)}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1.5 sm:gap-2" role="group" aria-label={`${MONTHS[m - 1]} ${y}`}>
          {cells.map((d, i) => {
            if (!d) return <div key={i} aria-hidden />;
            const on = days.has(d);
            const isToday = d === today;
            return (
              <button key={d} type="button" onClick={() => toggle(d)} aria-pressed={on}
                aria-label={`${new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}${on ? ", taught" : ""}`}
                className={cn(
                  "relative grid aspect-square min-h-[44px] place-items-center rounded-2xl border text-sm font-medium tabular-nums transition duration-150 active:scale-95",
                  on ? "border-brand bg-brand text-brand-ink shadow-glow" : "border-line/70 bg-surface/70 hover:border-brand/50 hover:bg-brand/10",
                  isToday && !on && "border-brand text-brand ring-2 ring-brand/25",
                  isToday && on && "ring-2 ring-brand/40 ring-offset-2 ring-offset-surface",
                )}>
                {Number(d.slice(8))}
                {on ? <Check size={12} strokeWidth={3} className="absolute right-1.5 top-1.5 hidden opacity-90 sm:block" aria-hidden /> : null}
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded bg-brand" aria-hidden /> Taught <span className="ml-2 h-3 w-3 rounded border border-brand ring-2 ring-brand/25" aria-hidden /> Today</span>
          {month !== today.slice(0, 7) ? <Link href="/teacher/calendar" className="btn btn-sm">Jump to today</Link> : null}
        </div>
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex justify-center px-4 md:bottom-8" role="status" aria-live="polite">
        {msg ? <div className={cn("pop-in glass-strong rounded-full px-4 py-2 text-sm font-medium shadow-pop", msg.bad ? "text-bad" : "text-ink")}>{msg.text}</div> : null}
      </div>
    </div>
  );
}
