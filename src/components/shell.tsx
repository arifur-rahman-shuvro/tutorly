import Link from "next/link";
import type { ReactNode } from "react";
import { Bell, LogOut, Search } from "lucide-react";
import { Nav } from "@/components/nav";
import { ThemeToggle } from "@/components/client";
import { Logo } from "@/components/logo";
import type { SupabaseClient } from "@supabase/supabase-js";

export async function Shell({
  role, name, supabase, userId, children,
}: { role: "teacher" | "student"; name: string; supabase: SupabaseClient; userId: string; children: ReactNode }) {
  const [{ count }, { data: settings }] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).is("read_at", null),
    supabase.from("settings").select("tuition_name").maybeSingle(),
  ]);
  const base = role === "teacher" ? "/teacher" : "/student";

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="no-print sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-card focus:px-3 focus:py-2 focus:text-sm focus:shadow">Skip to content</a>
      <header className="no-print sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur">
        <div className="flex h-14 items-center gap-3 px-3 sm:px-5">
          <Link href={base} className="flex items-center gap-2" aria-label="Tutorly home">
            <Logo />
            <span className="hidden font-serif text-lg font-semibold sm:inline">{settings?.tuition_name || "Tutorly"}</span>
          </Link>
          {role === "teacher" ? (
            <form action="/teacher/search" role="search" className="mx-auto hidden max-w-md flex-1 sm:block">
              <div className="relative">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
                <input name="q" type="search" className="input !min-h-[36px] pl-9" placeholder="Search students, groups, notes, exams, notices" aria-label="Search" />
              </div>
            </form>
          ) : <div className="flex-1" />}
          <div className="ml-auto flex items-center gap-1">
            {role === "teacher" ? <Link href="/teacher/search" className="btn btn-ghost btn-sm sm:hidden" aria-label="Search"><Search size={18} /></Link> : null}
            <Link href={`${base}/notifications`} className="btn btn-ghost btn-sm relative" aria-label={`Notifications${count ? `, ${count} unread` : ""}`}>
              <Bell size={18} />
              {count ? <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-bad px-1 text-[10px] font-bold text-white">{count > 99 ? "99+" : count}</span> : null}
            </Link>
            <ThemeToggle />
            <span className="mx-1 hidden max-w-[10rem] truncate text-sm text-muted lg:inline">{name}</span>
            <form action="/auth/signout" method="post">
              <button className="btn btn-ghost btn-sm" aria-label="Log out"><LogOut size={18} /></button>
            </form>
          </div>
        </div>
      </header>
      <div className="flex flex-1">
        <Nav role={role} />
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 outline-none px-3 pb-28 pt-5 sm:px-6 md:pb-10">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
