"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureConfig, pushTest } from "@/lib/push";
import { PUSH_KINDS } from "@/lib/notification-templates";
import { validTimeZone } from "@/lib/quiet-hours";

async function me() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Please sign in again.");
  return { supabase, user };
}

/** Public VAPID key for the browser. Also records this site's address the first time, so the database knows where to send. */
export async function getPushKey(): Promise<string> {
  await me();
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const cfg = await ensureConfig(host ? `https://${host}` : undefined);
  return cfg.vapid_public;
}

const Sub = z.object({
  endpoint: z.string().url().max(1000).refine((u) => u.startsWith("https://"), "https only"),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(10).max(100) }),
});

export async function savePushSubscription(input: unknown): Promise<{ ok: boolean; error?: string }> {
  const { supabase, user } = await me();
  const p = Sub.safeParse(input);
  if (!p.success) return { ok: false, error: "This browser sent an invalid subscription." };
  const ua = (await headers()).get("user-agent")?.slice(0, 200) ?? null;
  // The endpoint is unique: if the same phone was used by another account earlier, move it to this one.
  await createAdminClient().from("push_subscriptions").delete().eq("endpoint", p.data.endpoint);
  const { error } = await supabase.from("push_subscriptions").insert({ user_id: user.id, endpoint: p.data.endpoint, p256dh: p.data.keys.p256dh, auth: p.data.keys.auth, user_agent: ua });
  return error ? { ok: false, error: "Could not save. Try again." } : { ok: true };
}

export async function removePushSubscription(endpoint: string): Promise<{ ok: boolean }> {
  const { supabase } = await me();
  await supabase.from("push_subscriptions").delete().eq("endpoint", String(endpoint).slice(0, 1000));
  return { ok: true };
}

const HM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const Prefs = z.object({
  enabled: z.boolean(), sound: z.boolean(), vibrate: z.boolean(),
  min_priority: z.enum(["low", "normal", "urgent"]),
  muted: z.array(z.string()).max(30),
  quiet_enabled: z.boolean(), quiet_start: HM, quiet_end: HM,
  tz: z.string().max(60).refine(validTimeZone, "Unknown time zone"),
  exam_remind_30m: z.boolean(), exam_remind_1d: z.boolean(), hw_remind_24h: z.boolean(), hw_remind_1h: z.boolean(),
  lang: z.enum(["en", "bn"]),
});
export type PushPrefsInput = z.infer<typeof Prefs>;

/** Saves all notification preferences. Muting never stops the in-app notification, only the phone alert. */
export async function savePushPrefs(input: unknown): Promise<{ ok: boolean; error?: string }> {
  const { supabase, user } = await me();
  const p = Prefs.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Invalid settings." };
  const { muted, ...rest } = p.data;
  const muted_kinds = muted.filter((k) => (PUSH_KINDS as readonly string[]).includes(k));
  const { error } = await supabase.from("push_prefs").upsert({ user_id: user.id, ...rest, muted_kinds, updated_at: new Date().toISOString() });
  return error ? { ok: false, error: "Could not save. Try again." } : { ok: true };
}

export async function removeDevice(id: string): Promise<{ ok: boolean }> {
  const { supabase } = await me();
  if (!z.string().uuid().safeParse(id).success) return { ok: false };
  await supabase.from("push_subscriptions").delete().eq("id", id); // RLS: own devices only
  return { ok: true };
}

export async function sendTestPush(): Promise<{ sent: number }> {
  const { user } = await me();
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  await ensureConfig(host ? `https://${host}` : undefined);
  return pushTest(user.id);
}
