import Link from "next/link";
import { requireTeacher } from "@/lib/auth";
import { PageHeader, Section, Stat, MiniBars, Flash } from "@/components/ui";
import { KIND_LABELS } from "@/lib/notification-templates";
import type { Search } from "@/lib/utils";

export const metadata = { title: "Notification report" };

const iso = (d: Date) => d.toISOString().slice(0, 10);
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase } = await requireTeacher();
  const today = new Date();
  const ok = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const to = ok(sp.to) ?? iso(today);
  const from = ok(sp.from) ?? iso(new Date(today.getTime() - 29 * 86400000));
  const { data, error } = await supabase.rpc("push_analytics", { p_from: from, p_to: to });
  const a = (data ?? {}) as Record<string, number> & { by_kind?: Record<string, number> };
  const kinds = Object.entries(a.by_kind ?? {}).sort((x, y) => y[1] - x[1]);

  return (
    <>
      <PageHeader title="Notification report" subtitle="Totals only. No student names, no message text." crumbs={[{ label: "Notifications", href: "/teacher/notifications" }, { label: "Report" }]} />
      <Flash err={error ? "Could not load the report." : undefined} />
      <form className="card mb-4 flex flex-wrap items-end gap-3" method="get">
        <label className="text-sm">From<input type="date" name="from" defaultValue={from} className="input mt-1" /></label>
        <label className="text-sm">To<input type="date" name="to" defaultValue={to} className="input mt-1" /></label>
        <button className="btn btn-primary">Show</button>
        <Link href="/teacher/notifications/analytics" className="btn btn-ghost">Last 30 days</Link>
      </form>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Notifications created" value={a.created ?? 0} hue="brand" />
        <Stat label="Read" value={pct(a.read ?? 0, a.created ?? 0)} note={`${a.read ?? 0} of ${a.created ?? 0}`} hue="sky" />
        <Stat label="Push attempts" value={a.attempts ?? 0} hue="accent" note={`${a.retried ?? 0} needed a retry`} />
        <Stat label="Accepted by push service" value={pct(a.sent ?? 0, a.attempts ?? 0)} tone={a.failed ? "warn" : "good"} note={`${a.failed ?? 0} failed, ${a.expired ?? 0} expired devices`} />
        <Stat label="Taps on push" value={a.clicked ?? 0} hue="pink" note="Only counted when the app could report it" />
        <Stat label="Not pushed" value={a.skipped ?? 0} note="Muted, push off, or below priority" />
        <Stat label="Devices registered" value={a.devices ?? 0} />
      </div>

      <Section title="Most common types">
        {kinds.length ? <MiniBars label="Notifications by type" data={kinds.map(([k, v]) => ({ label: KIND_LABELS[k]?.label.en ?? k, value: v }))} /> : <p className="hint">Nothing in this period.</p>}
      </Section>
      <p className="hint mt-4">&ldquo;Accepted&rdquo; means the push service (Google, Apple, Mozilla) took the message. It does not prove the phone showed it.</p>
    </>
  );
}
