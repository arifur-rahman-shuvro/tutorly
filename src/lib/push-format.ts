import { renderNotification, defaultPriority, type Lang, type Params, type Priority, type Role } from "./notification-templates.ts";

export { PUSH_KINDS } from "./notification-templates.ts";
export type PushAction = { action: string; title: string };
export type PushMessageData = {
  title: string; body: string; url: string; id: string; kind: string; tag: string; priority: Priority;
  unread: number; actions: PushAction[]; requireInteraction: boolean; vibrate: number[]; silent: boolean;
  image?: string; ttl: number; at: number;
};
export type PushNotification = { id: string; kind: string; title: string; link: string | null; params?: Params; priority?: string | null };
export type PushContext = { unread: number; lang?: Lang; role?: Role; quiet?: boolean; sound?: boolean; vibrate?: boolean; imageHost?: string; now?: number };

/** Only links inside the person's own area are ever put in a push. */
export function safeLink(link: string | null, role: Role): string {
  const base = role === "teacher" ? "/teacher" : "/student";
  if (!link || !link.startsWith("/") || link.startsWith("//")) return "/";
  return link === base || link.startsWith(base + "/") ? link : "/";
}

/** Optional picture: https, our own storage host, public bucket path, short. Anything else is dropped. */
export function safeImage(url: unknown, host?: string): string | undefined {
  if (typeof url !== "string" || url.length > 400 || !host) return undefined;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.hostname !== host || !u.pathname.startsWith("/storage/v1/object/public/")) return undefined;
    return u.toString();
  } catch { return undefined; }
}

export function formatPush(n: PushNotification, ctx: PushContext): PushMessageData {
  const role = ctx.role ?? "student";
  const r = renderNotification(n, ctx.lang ?? "en", role);
  const priority = r.priority ?? defaultPriority(n.kind);
  const url = safeLink(n.link, role);
  const quiet = !!ctx.quiet;
  const urgent = priority === "urgent";
  const silent = quiet || ctx.sound === false; // the web has one switch for sound and vibration together
  const vibrate = silent || ctx.vibrate === false ? [] : urgent ? [200, 100, 200, 100, 300] : priority === "low" ? [80] : [120, 60, 120];
  return {
    title: `${r.emoji} ${r.title}`.slice(0, 80),
    body: r.body.slice(0, 160),
    url, id: n.id, kind: n.kind, priority,
    tag: `${n.kind}-${url}`,
    unread: ctx.unread,
    actions: [{ action: "open", title: r.open }, { action: "read", title: (ctx.lang ?? "en") === "bn" ? "পড়া হয়েছে" : "Mark as read" }],
    requireInteraction: !quiet && (urgent || n.kind === "exam" || n.kind === "notice"),
    vibrate, silent,
    image: safeImage((n.params as { image?: unknown } | null)?.image, ctx.imageHost),
    ttl: n.kind.endsWith("_reminder") ? 45 * 60 : urgent ? 3600 : 86400,
    at: ctx.now ?? Date.now(),
  };
}
