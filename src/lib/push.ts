import "server-only";
import { buildPushPayload, type PushSubscription } from "@block65/webcrypto-web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatPush, type PushMessageData, type PushNotification } from "@/lib/push-format";
import { defaultPriority, type Lang, type Role } from "@/lib/notification-templates";
import { inQuietHours } from "@/lib/quiet-hours";

export type PushConfig = { site_url: string | null; shared_secret: string; vapid_public: string; vapid_private: string };
type Admin = ReturnType<typeof createAdminClient>;
type Sub = { id: string; endpoint: string; p256dh: string; auth: string; fail_count?: number };
type Prefs = {
  enabled: boolean; sound: boolean; vibrate: boolean; min_priority: "low" | "normal" | "urgent"; muted_kinds: string[];
  quiet_enabled: boolean; quiet_start: string; quiet_end: string; tz: string; lang: Lang;
};
const DEFAULT_PREFS: Prefs = { enabled: true, sound: true, vibrate: true, min_priority: "low", muted_kinds: [], quiet_enabled: false, quiet_start: "22:00", quiet_end: "07:00", tz: "Asia/Dhaka", lang: "en" };
const RANK = { low: 0, normal: 1, urgent: 2 } as const;
const MAX_ATTEMPTS = 4;
const BACKOFF_S = [0, 60, 300, 1800]; // wait before attempt 2, 3, 4 (exponential-ish, then stop)

const b64u = (b: ArrayBuffer | Uint8Array) => {
  const u = b instanceof Uint8Array ? b : new Uint8Array(b);
  let s = ""; for (const x of u) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

async function generateKeys() {
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const pub = await crypto.subtle.exportKey("raw", kp.publicKey);
  const jwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
  return { vapid_public: b64u(pub), vapid_private: jwk.d!, shared_secret: b64u(crypto.getRandomValues(new Uint8Array(32))) };
}

/** Loads the push config, creating VAPID keys and the shared secret the first time. Nothing is stored in git or Cloudflare. */
export async function ensureConfig(origin?: string, force = false): Promise<PushConfig> {
  const admin = createAdminClient();
  const read = async () => (await admin.from("push_config").select("site_url, shared_secret, vapid_public, vapid_private").eq("id", 1).maybeSingle()).data as PushConfig | null;
  let cfg = await read();
  if (!cfg) {
    await admin.from("push_config").upsert({ id: 1, site_url: null, ...(await generateKeys()) }, { onConflict: "id", ignoreDuplicates: true });
    cfg = await read();
    if (!cfg) throw new Error("Could not create push config");
  }
  const okOrigin = origin && /^https:\/\/[^/]+$/.test(origin) ? origin : null;
  if (okOrigin && (!cfg.site_url || (force && cfg.site_url !== okOrigin))) {
    await admin.from("push_config").update({ site_url: okOrigin }).eq("id", 1);
    cfg.site_url = okOrigin;
  }
  return cfg;
}

type Outcome = { kind: "sent" } | { kind: "expired" } | { kind: "retry"; status: number; reason: string } | { kind: "failed"; status: number; reason: string };

async function sendTo(sub: Sub, cfg: PushConfig, m: PushMessageData): Promise<Outcome> {
  try {
    const subscription: PushSubscription = { endpoint: sub.endpoint, expirationTime: null, keys: { p256dh: sub.p256dh, auth: sub.auth } };
    // The encrypted payload carries display data only: text, a path inside the app, a notification id. No names of students beyond what the template allows, never credentials.
    const { ttl, ...data } = m;
    const payload = await buildPushPayload({ data: JSON.stringify(data), options: { ttl, urgency: m.priority === "urgent" ? "high" : m.priority === "low" ? "low" : "normal" } }, subscription,
      { subject: cfg.site_url ?? "mailto:no-reply@example.com", publicKey: cfg.vapid_public, privateKey: cfg.vapid_private });
    const res = await fetch(sub.endpoint, payload);
    if (res.ok) return { kind: "sent" };
    if (res.status === 404 || res.status === 410) return { kind: "expired" };
    if (res.status === 429 || res.status >= 500) return { kind: "retry", status: res.status, reason: `HTTP ${res.status}` };
    return { kind: "failed", status: res.status, reason: `HTTP ${res.status}` };
  } catch (e) {
    return { kind: "retry", status: 0, reason: `network: ${e instanceof Error ? e.name : "error"}`.slice(0, 80) };
  }
}

/** Writes the outcome of one attempt to the delivery log and keeps the device list healthy. */
async function record(admin: Admin, deliveryId: string, sub: Sub, attempt: number, o: Outcome) {
  const now = new Date().toISOString();
  if (o.kind === "sent") {
    await admin.from("push_deliveries").update({ status: "sent", attempt, http_status: 201, reason: null, next_retry_at: null, updated_at: now }).eq("id", deliveryId);
    await admin.from("push_subscriptions").update({ last_ok_at: now, fail_count: 0, last_error: null }).eq("id", sub.id);
  } else if (o.kind === "expired") {
    await admin.from("push_deliveries").update({ status: "expired", attempt, reason: "subscription gone", updated_at: now }).eq("id", deliveryId);
    await admin.from("push_subscriptions").delete().eq("id", sub.id);
  } else if (o.kind === "retry" && attempt < MAX_ATTEMPTS) {
    const next = new Date(Date.now() + BACKOFF_S[attempt] * 1000).toISOString();
    await admin.from("push_deliveries").update({ status: "retry", attempt, http_status: o.status, reason: o.reason, next_retry_at: next, updated_at: now }).eq("id", deliveryId);
  } else {
    const reason = o.kind === "retry" ? `${o.reason} (gave up)` : o.reason;
    await admin.from("push_deliveries").update({ status: "failed", attempt, http_status: o.status, reason, next_retry_at: null, updated_at: now }).eq("id", deliveryId);
    const fails = (sub.fail_count ?? 0) + 1;
    if (o.kind === "failed" && fails >= 5) await admin.from("push_subscriptions").delete().eq("id", sub.id); // keeps being rejected: a dead or foreign subscription
    else await admin.from("push_subscriptions").update({ fail_count: fails, last_error: reason.slice(0, 120) }).eq("id", sub.id);
  }
}

type Row = { id: string; user_id: string; kind: string; title: string; link: string | null; params: PushNotification["params"]; priority: string | null; read_at: string | null; created_at: string };

async function loadContext(admin: Admin, n: Row) {
  const [{ data: prof }, { data: prefsRow }, { count }] = await Promise.all([
    admin.from("profiles").select("role, status").eq("id", n.user_id).maybeSingle(),
    admin.from("push_prefs").select("enabled, sound, vibrate, min_priority, muted_kinds, quiet_enabled, quiet_start, quiet_end, tz, lang").eq("user_id", n.user_id).maybeSingle(),
    admin.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", n.user_id).is("read_at", null),
  ]);
  const prefs: Prefs = { ...DEFAULT_PREFS, ...(prefsRow ?? {}) } as Prefs;
  return { role: (prof?.role === "teacher" ? "teacher" : "student") as Role, active: !!prof && (prof.role === "teacher" || prof.status === "active"), prefs, unread: count ?? 1 };
}

function buildMessage(n: Row, c: { role: Role; prefs: Prefs; unread: number }): PushMessageData {
  const host = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname : undefined;
  return formatPush(n, {
    unread: c.unread, lang: c.prefs.lang, role: c.role, sound: c.prefs.sound, vibrate: c.prefs.vibrate, imageHost: host,
    quiet: inQuietHours(new Date(), { enabled: c.prefs.quiet_enabled, start: c.prefs.quiet_start, end: c.prefs.quiet_end, tz: c.prefs.tz }),
  });
}

async function skip(admin: Admin, n: Row, reason: string) {
  // One log row per notification. A repeated call hits the unique index and is ignored.
  await admin.from("push_deliveries").insert({ notification_id: n.id, kind: n.kind, status: "skipped", reason });
}

const NOTIFICATION_COLS = "id, user_id, kind, title, link, params, priority, read_at, created_at";

/**
 * Pushes one stored notification to every device of its owner. Safe to call twice: each (notification, device)
 * is claimed in the delivery log first, so a repeated call sends nothing new. The in-app notification already exists.
 */
export async function pushNotification(notificationId: string) {
  const admin = createAdminClient();
  const cfg = await ensureConfig();
  const { data } = await admin.from("notifications").select(NOTIFICATION_COLS).eq("id", notificationId).maybeSingle();
  const n = data as Row | null;
  if (!n) return { sent: 0 };
  const [c, { data: subs }] = await Promise.all([loadContext(admin, n), admin.from("push_subscriptions").select("id, endpoint, p256dh, auth, fail_count").eq("user_id", n.user_id)]);
  if (!subs?.length) return { sent: 0 };
  const prio = (n.priority ?? defaultPriority(n.kind)) as keyof typeof RANK;
  if (!c.active) { await skip(admin, n, "inactive"); return { sent: 0 }; }
  if (!c.prefs.enabled) { await skip(admin, n, "push off"); return { sent: 0 }; }
  if (c.prefs.muted_kinds.includes(n.kind)) { await skip(admin, n, "muted"); return { sent: 0 }; }
  if (RANK[prio] < RANK[c.prefs.min_priority]) { await skip(admin, n, "below priority"); return { sent: 0 }; }
  const msg = buildMessage(n, c);
  let sent = 0;
  await Promise.all((subs as Sub[]).map(async (s) => {
    const claim = await admin.from("push_deliveries").insert({ notification_id: n.id, subscription_id: s.id, kind: n.kind, status: "pending", attempt: 1 }).select("id").single();
    if (claim.error || !claim.data) return; // already handled by an earlier call
    const o = await sendTo(s, cfg, msg);
    await record(admin, claim.data.id, s, 1, o);
    if (o.kind === "sent") sent++;
  }));
  return { sent };
}

/** Called by the 2-minute database tick: retries temporary failures and unfinished claims, with a hard attempt limit. */
export async function runPushTick(limit = 20) {
  const admin = createAdminClient();
  const cfg = await ensureConfig();
  const nowIso = new Date().toISOString();
  const { data: due } = await admin.from("push_deliveries").select("id, notification_id, subscription_id, status, attempt, created_at, next_retry_at")
    .in("status", ["retry", "pending"]).or(`next_retry_at.lte.${nowIso},and(next_retry_at.is.null,created_at.lte.${new Date(Date.now() - 180_000).toISOString()})`)
    .order("created_at").limit(limit);
  let done = 0;
  for (const d of due ?? []) {
    const fin = (status: string, reason: string) => admin.from("push_deliveries").update({ status, reason, next_retry_at: null, updated_at: new Date().toISOString() }).eq("id", d.id);
    if (!d.notification_id || !d.subscription_id) { await fin("failed", "notification or device removed"); continue; }
    const [{ data: nd }, { data: sd }] = await Promise.all([
      admin.from("notifications").select(NOTIFICATION_COLS).eq("id", d.notification_id).maybeSingle(),
      admin.from("push_subscriptions").select("id, endpoint, p256dh, auth, fail_count").eq("id", d.subscription_id).maybeSingle(),
    ]);
    const n = nd as Row | null;
    if (!n || !sd) { await fin("failed", "notification or device removed"); continue; }
    if (n.read_at) { await fin("skipped", "already read"); continue; }
    const maxAgeMs = n.kind.endsWith("_reminder") ? 45 * 60_000 : 6 * 3600_000; // an old reminder is useless
    if (Date.now() - new Date(n.created_at).getTime() > maxAgeMs) { await fin("skipped", "expired before delivery"); continue; }
    const c = await loadContext(admin, n);
    if (!c.active || !c.prefs.enabled) { await fin("skipped", "push off"); continue; }
    const attempt = Math.min(MAX_ATTEMPTS, d.attempt + 1);
    const o = await sendTo(sd as Sub, cfg, buildMessage(n, c));
    await record(admin, d.id, sd as Sub, attempt, o);
    done++;
  }
  return { processed: done };
}

/** "Send a test": not logged against a notification, ignores mute and quiet hours so you can hear it. */
export async function pushTest(userId: string) {
  const admin = createAdminClient();
  const cfg = await ensureConfig();
  const { data: subs } = await admin.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", userId);
  if (!subs?.length) return { sent: 0 };
  const [{ data: prof }, { data: pr }] = await Promise.all([admin.from("profiles").select("role").eq("id", userId).maybeSingle(), admin.from("push_prefs").select("lang").eq("user_id", userId).maybeSingle()]);
  const role: Role = prof?.role === "teacher" ? "teacher" : "student";
  const msg = formatPush({ id: "test", kind: "test", title: "Notifications are working", link: role === "teacher" ? "/teacher" : "/student" }, { unread: 0, lang: (pr?.lang as Lang) ?? "en", role });
  msg.actions = [msg.actions[0]]; msg.requireInteraction = false;
  const results = await Promise.all((subs as Sub[]).map((s) => sendTo(s, cfg, msg)));
  const gone = (subs as Sub[]).filter((_, i) => results[i].kind === "expired").map((s) => s.id);
  if (gone.length) await admin.from("push_subscriptions").delete().in("id", gone);
  return { sent: results.filter((r) => r.kind === "sent").length };
}

/** Records that a push was tapped (measurable) after checking the notification belongs to the caller. */
export async function recordClick(notificationId: string) {
  await createAdminClient().from("push_deliveries").update({ clicked_at: new Date().toISOString() }).eq("notification_id", notificationId).is("clicked_at", null);
}
