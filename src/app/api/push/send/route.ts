import { ensureConfig, pushNotification } from "@/lib/push";
import { safeEqual } from "@/lib/otp";

export const dynamic = "force-dynamic";

/** Called by the database trigger (pg_net) for each new notification. Protected by a shared secret stored in push_config. */
export async function POST(req: Request) {
  const given = req.headers.get("x-push-secret") ?? "";
  let cfg;
  try { cfg = await ensureConfig(); } catch { return new Response("config", { status: 500 }); }
  if (!given || !safeEqual(given, cfg.shared_secret)) return new Response("forbidden", { status: 403 });
  const body = (await req.json().catch(() => null)) as { id?: unknown } | null;
  const id = typeof body?.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) ? body.id : null;
  if (!id) return new Response("bad request", { status: 400 });
  const r = await pushNotification(id);
  return Response.json(r);
}
