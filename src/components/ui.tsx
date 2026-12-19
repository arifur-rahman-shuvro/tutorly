import Link from "next/link";
import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Inbox, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { SuccessToast } from "@/components/toast";

export type Crumb = { label: string; href?: string };

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-2 text-xs text-muted">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((c, i) => (
          <li key={i} className="flex items-center gap-1">
            {i > 0 ? <ChevronRight size={12} aria-hidden /> : null}
            {c.href ? <Link href={c.href} className="hover:text-ink hover:underline">{c.label}</Link> : <span aria-current="page" className="text-ink">{c.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function PageHeader({ title, subtitle, actions, crumbs }: { title: string; subtitle?: ReactNode; actions?: ReactNode; crumbs?: Crumb[] }) {
  return (
    <div className="mb-6">
      {crumbs?.length ? <Breadcrumbs items={crumbs} /> : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[1.65rem] font-semibold leading-tight sm:text-3xl">{title}</h1>
          {subtitle ? <p className="mt-1.5 max-w-2xl text-sm text-muted">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}

export function Flash({ ok, err }: { ok?: string; err?: string }) {
  if (!ok && !err) return null;
  if (ok) return <SuccessToast message={ok} />;
  const good = false;
  return (
    <div
      role={good ? "status" : "alert"}
      className={cn(
        "fade-in mb-4 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm",
        good ? "border-good/30 bg-good/10 text-good" : "border-bad/30 bg-bad/10 text-bad",
      )}
    >
      {good ? <CheckCircle2 size={18} className="mt-0.5 shrink-0" /> : <AlertCircle size={18} className="mt-0.5 shrink-0" />}
      <span>{ok ?? err}</span>
    </div>
  );
}

export function Empty({ title, hint, action, icon: Icon = Inbox }: { title: string; hint?: string; action?: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="rounded-3xl border border-dashed border-brand/30 bg-[rgb(var(--glass)/0.5)] px-4 py-12 backdrop-blur-xl text-center">
      <span className="chip chip-solid hue-brand mx-auto mb-3 h-14 w-14 !rounded-2xl"><Icon size={24} aria-hidden /></span>
      <p className="font-semibold">{title}</p>
      {hint ? <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{hint}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Stat({ label, value, href, tone, icon: Icon, note, hue }: { hue?: "brand" | "accent" | "pink" | "amber" | "sky"; label: string; value: ReactNode; href?: string; tone?: "warn" | "good" | "bad"; icon?: LucideIcon; note?: ReactNode }) {
  const h = tone === "warn" ? "hue-amber" : tone === "good" ? "hue-good" : tone === "bad" ? "hue-bad" : `hue-${hue ?? "brand"}`;
  const body = (
    <div className={cn("card h-full overflow-hidden", h, href && "card-hover")}>
      <div className="pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full bg-[rgb(var(--c)/0.22)] blur-2xl" aria-hidden />
      <div className="flex items-start justify-between gap-2">
        <div className="relative text-xs font-semibold text-muted">{label}</div>
        {Icon ? <span className="chip chip-solid relative h-9 w-9"><Icon size={17} aria-hidden /></span> : null}
      </div>
      <div className={cn("relative mt-2 text-3xl font-bold tabular-nums tracking-tight", tone === "warn" && "text-warn", tone === "good" && "text-good", tone === "bad" && "text-bad")}>{value}</div>
      {note ? <div className="mt-1 text-xs text-muted">{note}</div> : null}
    </div>
  );
  return href ? <Link href={href} className="block h-full rounded-2xl">{body}</Link> : body;
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="label">{label}</span>
      {children}
      {hint ? <span className="hint block">{hint}</span> : null}
    </label>
  );
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-7">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2.5 text-base font-bold tracking-tight sm:text-lg"><span className="h-5 w-1.5 rounded-full bg-gradient-to-b from-brand to-accent" aria-hidden />{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    active: "badge-good", published: "badge-good", answered: "badge-good", reviewed: "badge-good", open: "badge-good", submitted: "badge-good",
    pending: "badge-warn", draft: "badge-warn", upcoming: "badge-warn", in_progress: "badge-warn",
    held: "badge-good", scheduled: "badge-warn", makeup: "badge-warn", cancelled: "",
    inactive: "", archived: "", closed: "", removed: "",
  };
  return <span className={cn("badge", map[status])}>{status.replace("_", " ")}</span>;
}

export function Avatar({ name }: { name: string }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
  return (
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand/25 to-accent/20 text-sm font-semibold text-brand" aria-hidden>
      {initials || "?"}
    </span>
  );
}

/** Tiny inline sparkline for score history (percentages 0-100). */
export function Spark({ values, label }: { values: number[]; label: string }) {
  if (values.length < 2) return <span className="text-xs text-muted">Not enough results yet</span>;
  const w = 180, h = 44, p = 4;
  const pts = values.map((v, i) => [p + (i * (w - 2 * p)) / (values.length - 1), h - p - (Math.max(0, Math.min(100, v)) / 100) * (h - 2 * p)]);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} className="h-11 w-44 text-brand">
      <polyline fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={pts.map((q) => q.join(",")).join(" ")} />
      {pts.map((q, i) => <circle key={i} cx={q[0]} cy={q[1]} r="2.5" fill="currentColor" />)}
    </svg>
  );
}

export function ProgressBar({ value, tone }: { value: number; tone?: "good" | "warn" | "bad" }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full rounded-full bg-brand", tone === "good" && "bg-good", tone === "warn" && "bg-warn", tone === "bad" && "bg-bad")} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton h-4 w-full", className)} aria-hidden />;
}

/** Pagination as plain links so it works without JS. `hrefFor(page)` builds the URL. */
export function Pagination({ page, pages, hrefFor }: { page: number; pages: number; hrefFor: (p: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pagination" className="mt-4 flex items-center justify-center gap-2 text-sm">
      {page > 1 ? <Link className="btn btn-sm" href={hrefFor(page - 1)}><ChevronLeft size={14} aria-hidden /> Prev</Link> : <span className="btn btn-sm" aria-disabled="true"><ChevronLeft size={14} aria-hidden /> Prev</span>}
      <span className="text-muted">Page {page} of {pages}</span>
      {page < pages ? <Link className="btn btn-sm" href={hrefFor(page + 1)}>Next <ChevronRight size={14} aria-hidden /></Link> : <span className="btn btn-sm" aria-disabled="true">Next <ChevronRight size={14} aria-hidden /></span>}
    </nav>
  );
}

/** Small bar chart over real values. Pure SVG-free CSS bars; labels come from the caller. */
export function MiniBars({ data, label, format }: { data: { label: string; value: number; tone?: "good" | "warn" | "bad" }[]; label: string; format?: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <ul className="space-y-2.5" aria-label={label}>
      {data.map((d) => (
        <li key={d.label} className="text-sm">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="min-w-0 truncate">{d.label}</span>
            <span className="shrink-0 font-medium tabular-nums">{format ? format(d.value) : d.value}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-sunken">
            <div className={cn("h-full rounded-full bg-brand", d.tone === "good" && "bg-good", d.tone === "warn" && "bg-warn", d.tone === "bad" && "bg-bad")} style={{ width: `${(d.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Ring gauge for a 0-100 value. */
export function Ring({ value, label, size = 88 }: { value: number; label: string; size?: number }) {
  const v = Math.max(0, Math.min(100, value));
  const r = 36, c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox="0 0 88 88" role="img" aria-label={`${label}: ${Math.round(v)}%`} className="shrink-0">
      <circle cx="44" cy="44" r={r} fill="none" stroke="rgb(var(--sunken))" strokeWidth="9" />
      <circle cx="44" cy="44" r={r} fill="none" stroke="rgb(var(--brand))" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} transform="rotate(-90 44 44)" />
      <text x="44" y="49" textAnchor="middle" className="fill-ink text-[17px] font-semibold">{Math.round(v)}%</text>
    </svg>
  );
}
