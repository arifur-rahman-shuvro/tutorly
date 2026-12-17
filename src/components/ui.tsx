import Link from "next/link";
import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold sm:text-[1.7rem]">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Flash({ ok, err }: { ok?: string; err?: string }) {
  if (!ok && !err) return null;
  const good = !!ok;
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

export function Empty({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line px-4 py-10 text-center">
      <p className="font-medium">{title}</p>
      {hint ? <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{hint}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Stat({ label, value, href, tone }: { label: string; value: ReactNode; href?: string; tone?: "warn" | "good" }) {
  const body = (
    <div className={cn("card h-full transition-colors", href && "hover:bg-sunken")}>
      <div className="text-xs font-medium uppercase tracking-wide text-muted">{label}</div>
      <div className={cn("mt-1 font-serif text-3xl font-semibold", tone === "warn" && "text-warn", tone === "good" && "text-good")}>{value}</div>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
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
    <section className="mb-6">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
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
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand/15 text-sm font-semibold text-brand" aria-hidden>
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
