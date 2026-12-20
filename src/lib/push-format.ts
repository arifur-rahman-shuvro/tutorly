/** Turns a notification row into a rich push message. Pure, so it can be unit tested. */
export type PushAction = { action: string; title: string };
export type PushMessageData = {
  title: string; body: string; url: string; id: string; kind: string; tag: string;
  unread: number; actions: PushAction[]; requireInteraction: boolean; vibrate: number[]; at: number;
};

const KINDS: Record<string, { emoji: string; label: string; open: string; urgent?: boolean }> = {
  exam: { emoji: "📝", label: "Exam", open: "Open exam", urgent: true },
  homework: { emoji: "📚", label: "Homework", open: "Open homework" },
  notice: { emoji: "📢", label: "Notice", open: "Read notice", urgent: true },
  resource: { emoji: "📖", label: "New note", open: "Open note" },
  reply: { emoji: "💬", label: "Answer", open: "See answer" },
  feedback: { emoji: "✅", label: "Feedback", open: "See feedback" },
  problem: { emoji: "❓", label: "Question", open: "Answer now" },
  reset: { emoji: "🔑", label: "Password", open: "Open" },
  test: { emoji: "🔔", label: "Test", open: "Open" },
};

export function pushKindLabel(kind: string): string {
  return KINDS[kind]?.label ?? "Update";
}
export const PUSH_KINDS = ["exam", "homework", "notice", "resource", "reply", "feedback", "problem"] as const;

export function formatPush(n: { id: string; kind: string; title: string; link: string | null }, unread: number, now = Date.now()): PushMessageData {
  const k = KINDS[n.kind] ?? { emoji: "🔔", label: "Update", open: "Open" };
  const url = n.link && n.link.startsWith("/") ? n.link : "/";
  // "New exam: Chapter 3 test" -> title "📝 New exam", body "Chapter 3 test"
  const m = /^([^:]{1,40}):\s*(.+)$/.exec(n.title);
  const title = `${k.emoji} ${m ? m[1] : k.label}`;
  const body = m ? m[2] : n.title;
  return {
    title, body: body.slice(0, 160), url, id: n.id, kind: n.kind,
    tag: `${n.kind}-${url}`, // same item twice replaces instead of stacking
    unread,
    actions: [{ action: "open", title: k.open }, { action: "read", title: "Mark as read" }],
    requireInteraction: !!k.urgent,
    vibrate: k.urgent ? [180, 80, 180, 80, 260] : [120, 60, 120],
    at: now,
  };
}
