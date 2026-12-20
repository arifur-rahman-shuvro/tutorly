import { ensureConfig, runPushTick } from "@/lib/push";
import { safeEqual } from "@/lib/otp";

export const dynamic = "force-dynamic";

/** Called by the database every 2 minutes, only when a retry is due. Retries are capped and spaced out. */
export async function POST(req: Request) {
  const given = req.headers.get("x-push-secret") ?? "";
  let cfg;
  try { cfg = await ensureConfig(); } catch { return new Response("config", { status: 500 }); }
  if (!given || !safeEqual(given, cfg.shared_secret)) return new Response("forbidden", { status: 403 });
  return Response.json(await runPushTick());
}
