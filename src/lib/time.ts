// All exam windows, deadlines and lecture dates are in Bangladesh time (UTC+6, no daylight saving).
export const TZ = "Asia/Dhaka";
const OFFSET = "+06:00";

export function fmtDateTime(iso?: string | null) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ, day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true,
  }).format(new Date(iso));
}

export function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  const d = iso.length === 10 ? new Date(iso + "T00:00:00" + OFFSET) : new Date(iso);
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(d);
}

export function fmtDuration(seconds?: number | null) {
  if (seconds == null) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${String(s).padStart(2, "0")}s` : `${s}s`;
}

/** "2026-12-16T09:30" typed in a datetime-local input (Dhaka time) -> UTC ISO string. */
export function fromLocalInput(value: FormDataEntryValue | null): string | null {
  const v = String(value ?? "").trim();
  if (!v) return null;
  const d = new Date(v.length === 16 ? v + ":00" + OFFSET : v + OFFSET);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

/** UTC ISO string -> value for a datetime-local input, in Dhaka time. */
export function toLocalInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + 6 * 3600 * 1000);
  return d.toISOString().slice(0, 16);
}

/** Today's date in Dhaka as YYYY-MM-DD. */
export function todayDhaka(): string {
  return new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 10);
}

export function timeAgo(iso: string) {
  const s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return fmtDate(iso);
}

export function examState(e: { window_start?: string | null; window_end?: string | null }) {
  const now = Date.now();
  if (e.window_start && now < new Date(e.window_start).getTime()) return "upcoming" as const;
  if (e.window_end && now > new Date(e.window_end).getTime()) return "closed" as const;
  return "open" as const;
}
