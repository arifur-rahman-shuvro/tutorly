import Link from "next/link";
import { ExternalLink, Pin } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { targetSummaries } from "@/lib/data";
import { togglePin } from "@/app/teacher/notices/actions";

export async function PinnedNotices({ role, supabase }: { role: "teacher" | "student"; supabase: SupabaseClient }) {
  const base = role === "teacher" ? "/teacher" : "/student";
  const { data: pinned } = await supabase.from("notices").select("id, title, body, link_url").eq("pinned", true).lte("publish_at", new Date().toISOString()).order("publish_at", { ascending: false }).limit(3);
  const to = role === "teacher" && (pinned ?? []).length ? await targetSummaries(supabase, "notice_id", (pinned ?? []).map((n) => n.id)) : {};
  return (
    (pinned ?? []).length > 0 ? (
              <section aria-label="Pinned notices" className="no-print mb-6 space-y-2">
                {(pinned ?? []).map((n) => (
                  <div key={n.id} className="relative overflow-hidden rounded-3xl border border-amber/50 p-4 shadow-pop backdrop-blur-xl" style={{ background: "linear-gradient(135deg, rgb(var(--amber) / 0.28), rgb(var(--pink) / 0.16))" }}>
                    <div className="flex items-start gap-3">
                      <span className="chip chip-solid hue-amber h-10 w-10 !rounded-2xl"><Pin size={18} fill="currentColor" aria-hidden /></span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-amber">Pinned notice</div>
                        <div className="font-semibold">{n.title}</div>
                        {role === "teacher" ? <div className="text-xs text-muted">To: {to[n.id] ?? "—"}</div> : null}
                        {n.body ? <p className="mt-0.5 line-clamp-3 whitespace-pre-wrap text-sm text-ink/80">{n.body}</p> : null}
                        <div className="mt-2 flex flex-wrap gap-2">
                          <Link href={`${base}/notices`} className="btn btn-sm">All notices</Link>
                          {role === "teacher" ? (
                            <form action={togglePin}><input type="hidden" name="id" value={n.id} /><input type="hidden" name="pin" value="0" /><input type="hidden" name="next" value="/teacher" /><button className="btn btn-sm">Unpin</button></form>
                          ) : null}
                          {n.link_url ? <a href={n.link_url} target="_blank" rel="noopener noreferrer" className="btn btn-sm"><ExternalLink size={14} aria-hidden /> Open link</a> : null}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </section>
    ) : null
  );
}
