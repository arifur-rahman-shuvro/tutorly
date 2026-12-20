import "server-only";
import { buildPushPayload, type PushSubscription } from "@block65/webcrypto-web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatPush } from "@/lib/push-format";

export type PushConfig = { site_url: string | null; shared_secret: string; vapid_public: string; vapid_private: string };

const b64u = (b: ArrayBuffer | Uint8Array) => {
  const u = b instanceof Uint8Array ? b : new Uint8Array(b);
  let s = ""; for (const x of u) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

async function generateKeys() {
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const pub = await crypto.subtle.exportKey("raw", kp.publicKey);
  const jwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
  const secret = b64u(crypto.getRandomValues(new Uint8Array(32)));
  return { vapid_public: b64u(pub), vapid_private: jwk.d!, shared_secret: secret };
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

type Sub = { id: string; endpoint: string; p256dh: string; auth: string };

async function sendTo(sub: Sub, cfg: PushConfig, data: unknown, ttl = 60 * 60 * 24): Promise<"ok" | "gone" | "fail"> {
  try {
    const subscription: PushSubscription = { endpoint: sub.endpoint, expirationTime: null, keys: { p256dh: sub.p256dh, auth: sub.auth } };
    const payload = await buildPushPayload({ data: JSON.stringify(data), options: { ttl, urgency: "high" } }, subscription,
      { subject: cfg.site_url ?? "mailto:no-reply@example.com", publicKey: cfg.vapid_public, privateKey: cfg.vapid_private });
    const res = await fetch(sub.endpoint, payload);
    if (res.status === 404 || res.status === 410) return "gone";
    return res.ok ? "ok" : "fail";
  } catch {
    return "fail";
  }
}

/** Pushes one stored notification to every device of its owner (respecting muted kinds). */
export async function pushNotification(notificationId: string) {
  const admin = createAdminClient();
  const cfg = await ensureConfig();
  const { data: n } = await admin.from("notifications").select("id, user_id, kind, title, link").eq("id", notificationId).maybeSingle();
  if (!n) return { sent: 0 };
  const [{ data: prefs }, { data: subs }, { count }] = await Promise.all([
    admin.from("push_prefs").select("muted_kinds").eq("user_id", n.user_id).maybeSingle(),
    admin.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", n.user_id),
    admin.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", n.user_id).is("read_at", null),
  ]);
  if ((prefs?.muted_kinds ?? []).includes(n.kind) || !subs?.length) return { sent: 0 };
  const msg = formatPush(n, count ?? 1);
  return deliver(subs, cfg, msg);
}

export async function pushTest(userId: string) {
  const admin = createAdminClient();
  const cfg = await ensureConfig();
  const { data: subs } = await admin.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", userId);
  if (!subs?.length) return { sent: 0 };
  const msg = formatPush({ id: "test", kind: "test", title: "Tutorly: Notifications are working", link: "/" }, 0);
  msg.actions = [{ action: "open", title: "Open Tutorly" }];
  msg.requireInteraction = false;
  return deliver(subs, cfg, msg);
}

async function deliver(subs: Sub[], cfg: PushConfig, msg: unknown) {
  const admin = createAdminClient();
  const results = await Promise.all(subs.map((s) => sendTo(s, cfg, msg)));
  const gone = subs.filter((_, i) => results[i] === "gone").map((s) => s.id);
  const ok = subs.filter((_, i) => results[i] === "ok").map((s) => s.id);
  if (gone.length) await admin.from("push_subscriptions").delete().in("id", gone);
  if (ok.length) await admin.from("push_subscriptions").update({ last_ok_at: new Date().toISOString() }).in("id", ok);
  return { sent: ok.length };
}
