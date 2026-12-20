import Link from "next/link";
import { BellRing, Check, Settings, Trash2 } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Empty, Flash, PageHeader, Pagination } from "@/components/ui";
import { ConfirmButton } from "@/components/client";
import { NotifSync } from "@/components/notif-sync";
import { timeAgo } from "@/lib/time";
import { cn } from "@/lib/utils";
import { clearNotifications, deleteNotification, markAllRead, markOneRead, openNotification } from "@/app/account-actions";
import { renderNotification, type Lang, type Priority } from "@/lib/notification-templates";
import { validTimeZone } from "@/lib/quiet-hours";

const PAGE = 30;
type Row = { id: string; title: string; kind: string; link: string | null; read_at: string | null; created_at: string; params: Record<string, string> | null; priority: Priority | null };

function dayKey(iso: string | Date, tz: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

export async function NotificationsView({ supabase, userId, base, ok, err, f, p, reportHref }: { reportHref?: string; supabase: SupabaseClient; userId: string; base: "/teacher" | "/student"; ok?: string; err?: string; f?: string; p?: string }) {
  const filter = f === "unread" || f === "read" ? f : "all";
  const page = Math.max(1, parseInt(p ?? "1", 10) || 1);
  const role = base === "/teacher" ? "teacher" : "student";

  let q = supabase.from("notifications").select("id, title, kind, link, read_at, created_at, params, priority", { count: "exact" }).eq("user_id", userId);
  if (filter === "unread") q = q.is("read_at", null);
  if (filter === "read") q = q.not("read_at", "is", null);
  const [{ data, count }, { count: unreadAll }, { count: total }, { data: pref }] = await Promise.all([
    q.order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).is("read_at", null),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId),
    supabase.from("push_prefs").select("lang, tz").eq("user_id", userId).maybeSingle(),
  ]);
  const lang: Lang = pref?.lang === "bn" ? "bn" : "en";
  const tz = pref?.tz && validTimeZone(pref.tz) ? pref.tz : "Asia/Dhaka";
  const rows = (data ?? []) as Row[];
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const hrefFor = (n: number, ff = filter) => `${base}/notifications?${new URLSearchParams({ ...(ff !== "all" ? { f: ff } : {}), ...(n > 1 ? { p: String(n) } : {}) })}`.replace(/\?$/, "");
  const back = hrefFor(page);

  const today = dayKey(new Date(), tz), yesterday = dayKey(new Date(Date.now() - 86400000), tz);
  const groups: { label: string; items: Row[] }[] = [];
  for (const n of rows) {
    const k = dayKey(n.created_at, tz);
    const label = k === today ? "Today" : k === yesterday ? "Yesterday" : "Earlier";
    const g = groups.find((x) => x.label === label);
    if (g) g.items.push(n); else groups.push({ label, items: [n] });
  }
  const tabs: [string, string, number | null][] = [["all", "All", total ?? 0], ["unread", "Unread", unreadAll ?? 0], ["read", "Read", (total ?? 0) - (unreadAll ?? 0)]];

  return (
    <>
      <NotifSync />
      <PageHeader title="Notifications" subtitle={unreadAll ? `${unreadAll} unread` : "You are up to date."}
        actions={<div className="flex flex-wrap gap-2">
          {reportHref ? <Link href={reportHref} className="btn btn-sm btn-ghost">Report</Link> : null}
          <Link href={`${base}/settings`} className="btn btn-sm btn-ghost"><Settings size={14} aria-hidden /> Alerts</Link>
          {unreadAll ? <form action={markAllRead}><input type="hidden" name="base" value={base} /><button className="btn btn-sm"><Check size={14} aria-hidden /> Mark all as read</button></form> : null}
        </div>} />
      <Flash ok={ok} err={err} />

      <nav aria-label="Filter notifications" className="mb-3 flex gap-1 rounded-xl bg-sunken p-1">
        {tabs.map(([key, label, n]) => (
          <Link key={key} href={hrefFor(1, key as typeof filter)} aria-current={filter === key ? "page" : undefined}
            className={cn("flex-1 rounded-lg px-3 py-2 text-center text-sm font-medium", filter === key ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink")}>
            {label} <span className="text-xs text-muted">{n}</span>
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <Empty title={filter === "unread" ? "Nothing unread" : filter === "read" ? "No read notifications" : "No notifications yet"} hint="New notes, exams, homework, notices and replies will appear here." />
      ) : (
        <div className="space-y-4">
          {groups.map((g) => (
            <section key={g.label} aria-label={g.label}>
              <h2 className="mb-1 px-1 text-xs font-semibold uppercase tracking-wide text-muted">{g.label}</h2>
              <ul className="card-flat divide-y divide-line">
                {g.items.map((n) => {
                  const r = renderNotification(n, lang, role);
                  const urgent = r.priority === "urgent";
                  return (
                    <li key={n.id} className={cn("flex items-stretch", urgent && !n.read_at && "border-l-4 border-bad")}>
                      <form action={openNotification} className="min-w-0 flex-1">
                        <input type="hidden" name="id" value={n.id} /><input type="hidden" name="base" value={base} />
                        <button className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-sunken">
                          <span className="mt-0.5 shrink-0 text-base" aria-hidden>{r.emoji}</span>
                          <span className="min-w-0 flex-1">
                            <span className={cn("block", !n.read_at && "font-semibold")}>{r.title}{urgent ? <span className="ml-2 rounded bg-bad/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-bad">Urgent</span> : null}</span>
                            {r.body ? <span className="block truncate text-sm text-muted">{r.body}</span> : null}
                            <span className="block text-xs text-muted">{timeAgo(n.created_at)}</span>
                          </span>
                          {!n.read_at ? <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-brand" aria-label="unread" /> : null}
                        </button>
                      </form>
                      <div className="flex shrink-0 items-center gap-0.5 pr-2">
                        {!n.read_at ? (
                          <form action={markOneRead}><input type="hidden" name="id" value={n.id} /><input type="hidden" name="base" value={base} /><input type="hidden" name="back" value={back} />
                            <button className="btn btn-ghost btn-icon btn-sm" aria-label="Mark as read" title="Mark as read"><Check size={16} aria-hidden /></button></form>
                        ) : null}
                        <form action={deleteNotification}><input type="hidden" name="id" value={n.id} /><input type="hidden" name="base" value={base} /><input type="hidden" name="back" value={back} />
                          <button className="btn btn-ghost btn-icon btn-sm" aria-label="Delete notification" title="Delete"><Trash2 size={16} aria-hidden /></button></form>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {pages > 1 ? <Pagination page={page} pages={pages} hrefFor={(n) => hrefFor(n)} /> : null}
        </div>
      )}

      {(total ?? 0) > 0 ? (
        <div className="mt-6 flex flex-wrap gap-2">
          {(total ?? 0) - (unreadAll ?? 0) > 0 ? (
            <form action={clearNotifications}><input type="hidden" name="base" value={base} /><input type="hidden" name="scope" value="read" />
              <ConfirmButton message="Delete all notifications you have already read?" className="btn btn-sm btn-ghost"><Trash2 size={14} aria-hidden /> Clear read</ConfirmButton></form>
          ) : null}
          <form action={clearNotifications}><input type="hidden" name="base" value={base} /><input type="hidden" name="scope" value="all" />
            <ConfirmButton message="Delete your entire notification history? This cannot be undone." className="btn btn-sm btn-ghost text-bad"><BellRing size={14} aria-hidden /> Clear all history</ConfirmButton></form>
        </div>
      ) : null}
    </>
  );
}
