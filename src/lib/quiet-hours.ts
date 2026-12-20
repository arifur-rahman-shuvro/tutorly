/** Quiet hours in the person's own time zone. Overnight ranges (22:00 to 07:00) work. Pure module. */
export function validTimeZone(tz: string): boolean {
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; }
}

export function parseHM(s: string): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(s);
  if (!m) return 0;
  return Math.min(23, +m[1]) * 60 + Math.min(59, +m[2]);
}

export function minutesInZone(d: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const h = +(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = +(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

export function inQuietHours(now: Date, q: { enabled: boolean; start: string; end: string; tz: string }): boolean {
  if (!q.enabled) return false;
  const tz = validTimeZone(q.tz) ? q.tz : "Asia/Dhaka";
  const s = parseHM(q.start), e = parseHM(q.end), cur = minutesInZone(now, tz);
  if (s === e) return false;
  return s < e ? cur >= s && cur < e : cur >= s || cur < e;
}
