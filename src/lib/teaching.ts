/** Pure helpers for the Teaching Calendar (dates are plain YYYY-MM-DD strings, no timezones). */

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_RE = /^(\d{4})-(\d{2})$/;

export function isValidDate(s: string): boolean {
  const m = DATE_RE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 2000 || y > 2100) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/** Returns a valid YYYY-MM, or the fallback. */
export function parseMonth(s: string | undefined, fallback: string): string {
  const m = s ? MONTH_RE.exec(s) : null;
  if (!m) return fallback;
  const y = Number(m[1]), mo = Number(m[2]);
  return y >= 2000 && y <= 2100 && mo >= 1 && mo <= 12 ? s! : fallback;
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

/** Monday-first cells for a month; null = filler. */
export function monthCells(month: string): (string | null)[] {
  const [y, m] = month.split("-").map(Number);
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  while (cells.length % 7) cells.push(null);
  return cells;
}

export function countInMonth(dates: Iterable<string>, month: string): number {
  const set = new Set(dates);
  let n = 0;
  for (const d of set) if (d.startsWith(month + "-")) n++;
  return n;
}

export function countInYear(dates: Iterable<string>, year: string): number {
  const set = new Set(dates);
  let n = 0;
  for (const d of set) if (d.startsWith(year + "-")) n++;
  return n;
}
