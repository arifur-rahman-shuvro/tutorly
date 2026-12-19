import Link from "next/link";
import type { ReactNode } from "react";
import { Bell, ExternalLink, LogOut, Pin, Search } from "lucide-react";
import { Nav } from "@/components/nav";
import { ThemeToggle } from "@/components/client";
import { Logo } from "@/components/logo";
import { Avatar } from "@/components/ui";
import type { SupabaseClient } from "@supabase/supabase-js";
import { targetSummaries } from "@/lib/data";
import { togglePin } from "@/app/teacher/notices/actions";

export async function Shell({
  role, name, supabase, userId, children,
}: { role: "teacher" | "student"; name: string; supabase: SupabaseClient; userId: string; children: ReactNode }) {
  const [{ count }, { data: settings }, { data: pinned }] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).is("read_at", null),
    supabase.from("settings").select("tuition_name").maybeSingle(),
    supabase.from("notices").select("id, title, body, link_url").eq("pinned", true).lte("publish_at", new Date().toISOString()).order("publish_at", { ascending: false }).limit(3),
  ]);
  const base = role === "teacher" ? "/teacher" : "/student";
  const to = role === "teacher" && (pinned ?? []).length ? await targetSummaries(supabase, "notice_id", (pinned ?? []).map((n) => n.id)) : {};

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="no-print sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:shadow">Skip to content</a>
      <header className="no-print glass-strong sticky top-0 z-30 border-x-0 border-t-0">
        <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-brand/0 via-accent/60 to-pink/0" aria-hidden />
        <div className="flex h-14 items-center gap-3 px-3 sm:px-5">
          <Link href={base} className="flex items-center gap-2" aria-label="Tutorly home">
            <Logo />
            <span className="hidden text-base font-semibold tracking-tight sm:inline">{settings?.tuition_name || "Tutorly"}</span>
          </Link>
          {role === "teacher" ? (
            <form action="/teacher/search" role="search" className="mx-auto hidden max-w-md flex-1 sm:block">
              <div className="relative">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
                <input name="q" type="search" className="input !min-h-[38px] bg-sunken/60 pl-9" placeholder="Search students, groups, notes, exams, notices" aria-label="Search" />
              </div>
            </form>
          ) : <div className="flex-1" />}
          <div className="ml-auto flex items-center gap-1">
            {role === "teacher" ? <Link href="/teacher/search" className="btn btn-ghost btn-icon btn-sm sm:hidden" aria-label="Search"><Search size={18} /></Link> : null}
            <Link href={`${base}/notifications`} className="btn btn-ghost btn-icon btn-sm relative" aria-label={`Notifications${count ? `, ${count} unread` : ""}`}>
              <Bell size={18} />
              {count ? <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-bad px-1 text-[10px] font-bold text-white">{count > 99 ? "99+" : count}</span> : null}
            </Link>
            <ThemeToggle />
            <span className="mx-1 hidden items-center gap-2 text-sm lg:flex"><Avatar name={name} /><span className="max-w-[10rem] truncate font-medium">{name}</span></span>
            <form action="/auth/signout" method="post">
              <button className="btn btn-ghost btn-icon btn-sm" aria-label="Log out" title="Log out"><LogOut size={18} /></button>
            </form>
          </div>
        </div>
      </header>
      <div className="flex flex-1">
        <Nav role={role} />
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 outline-none px-4 pb-28 pt-6 sm:px-6 md:px-8 md:pb-12">
          <div className="fade-in mx-auto max-w-6xl">
            {(pinned ?? []).length > 0 && (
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
                            <form action={togglePin}><input type="hidden" name="id" value={n.id} /><input type="hidden" name="pin" value="0" /><button className="btn btn-sm">Unpin</button></form>
                          ) : null}
                          {n.link_url ? <a href={n.link_url} target="_blank" rel="noopener noreferrer" className="btn btn-sm"><ExternalLink size={14} aria-hidden /> Open link</a> : null}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </section>
            )}
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
