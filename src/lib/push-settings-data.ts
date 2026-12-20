import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PushPrefsInput } from "@/app/push-actions";

/** Loads this person's saved preferences and devices (RLS: own rows only). */
export async function loadPushSettings(supabase: SupabaseClient, userId: string) {
  const [{ data: p }, { data: devices }] = await Promise.all([
    supabase.from("push_prefs").select("*").eq("user_id", userId).maybeSingle(),
    supabase.from("push_subscriptions").select("id, endpoint, user_agent, created_at, last_ok_at").eq("user_id", userId).order("created_at", { ascending: false }),
  ]);
  const initial: PushPrefsInput = {
    enabled: p?.enabled ?? true, sound: p?.sound ?? true, vibrate: p?.vibrate ?? true, min_priority: p?.min_priority ?? "low",
    muted: p?.muted_kinds ?? [], quiet_enabled: p?.quiet_enabled ?? false,
    quiet_start: String(p?.quiet_start ?? "22:00").slice(0, 5), quiet_end: String(p?.quiet_end ?? "07:00").slice(0, 5), tz: p?.tz ?? "Asia/Dhaka",
    exam_remind_30m: p?.exam_remind_30m ?? true, exam_remind_1d: p?.exam_remind_1d ?? false, hw_remind_24h: p?.hw_remind_24h ?? true, hw_remind_1h: p?.hw_remind_1h ?? false,
    lang: p?.lang === "bn" ? "bn" : "en",
  };
  return { initial, devices: devices ?? [] };
}
