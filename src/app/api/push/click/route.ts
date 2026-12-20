import { createClient } from "@/lib/supabase/server";
import { recordClick } from "@/lib/push";

export const dynamic = "force-dynamic";

/** Notification tapped. Counts only for the signed-in owner of that notification. */
export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("unauthorized", { status: 401 });
  const body = (await req.json().catch(() => null)) as { id?: unknown } | null;
  const id = typeof body?.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) ? body.id : null;
  if (!id) return new Response("bad request", { status: 400 });
  const { data } = await supabase.from("notifications").select("id").eq("id", id).eq("user_id", user.id).maybeSingle(); // RLS + owner check
  if (data) await recordClick(id);
  return new Response(null, { status: 204 });
}
