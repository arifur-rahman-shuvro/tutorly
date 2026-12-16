import { Bell } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Empty, Flash, PageHeader } from "@/components/ui";
import { timeAgo } from "@/lib/time";
import { cn } from "@/lib/utils";
import { markAllRead, openNotification } from "@/app/account-actions";

export async function NotificationsView({ supabase, userId, base, ok, err }: { supabase: SupabaseClient; userId: string; base: "/teacher" | "/student"; ok?: string; err?: string }) {
  const { data } = await supabase.from("notifications").select("id, title, kind, link, read_at, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(100);
  const unread = (data ?? []).filter((n) => !n.read_at).length;
  return (
    <>
      <PageHeader title="Notifications" subtitle={unread ? `${unread} unread` : "You are up to date."}
        actions={unread ? <form action={markAllRead}><input type="hidden" name="base" value={base} /><button className="btn btn-sm">Mark all as read</button></form> : undefined} />
      <Flash ok={ok} err={err} />
      {(data ?? []).length === 0 ? <Empty title="No notifications yet" hint="New notes, exams, homework, notices and replies will appear here." /> : (
        <ul className="card-flat divide-y divide-line">
          {(data ?? []).map((n) => (
            <li key={n.id}>
              <form action={openNotification}>
                <input type="hidden" name="id" value={n.id} /><input type="hidden" name="base" value={base} />
                <button className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-sunken">
                  <Bell size={16} className={cn("shrink-0", n.read_at ? "text-muted" : "text-brand")} aria-hidden />
                  <span className={cn("min-w-0 flex-1 truncate", !n.read_at && "font-semibold")}>{n.title}</span>
                  <span className="shrink-0 text-xs text-muted">{timeAgo(n.created_at)}</span>
                  {!n.read_at ? <span className="h-2 w-2 shrink-0 rounded-full bg-brand" aria-label="unread" /> : null}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
