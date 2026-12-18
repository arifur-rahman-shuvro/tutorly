"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BarChart3, Bookmark, BookOpen, CalendarDays, Database, ClipboardCheck, FileQuestion, GraduationCap, Home, Library, ListTree, Megaphone,
  MessageCircleQuestion, MoreHorizontal, NotebookPen, PanelLeftClose, PanelLeftOpen, Settings, Trophy, Users, Wallet, X, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Item = { href: string; label: string; icon: LucideIcon; match?: string[] };
type Group = { title: string; items: Item[] };
const HUES = ["hue-brand", "hue-accent", "hue-pink", "hue-amber", "hue-sky"];

const TEACHER_GROUPS: Group[] = [
  { title: "Overview", items: [{ href: "/teacher", label: "Today", icon: Home }] },
  { title: "People", items: [
    { href: "/teacher/students", label: "Students & Batches", icon: Users, match: ["/teacher/students", "/teacher/groups"] },
    { href: "/teacher/fees", label: "Fees", icon: Wallet },
  ] },
  { title: "Teaching", items: [
    { href: "/teacher/calendar", label: "Teaching Calendar", icon: CalendarDays },
    { href: "/teacher/curriculum", label: "Curriculum", icon: ListTree },
    { href: "/teacher/library", label: "Notes & Library", icon: Library },
    { href: "/teacher/homework", label: "Homework", icon: ClipboardCheck },
  ] },
  { title: "Assess", items: [
    { href: "/teacher/exams", label: "Exams", icon: GraduationCap },
    { href: "/teacher/bank", label: "Question Bank", icon: Database },
    { href: "/teacher/results", label: "Results", icon: Trophy },
    { href: "/teacher/reports", label: "Reports", icon: BarChart3 },
  ] },
  { title: "Connect", items: [
    { href: "/teacher/problems", label: "Problem Box", icon: MessageCircleQuestion },
    { href: "/teacher/notices", label: "Notices", icon: Megaphone },
    { href: "/teacher/settings", label: "Settings", icon: Settings },
  ] },
];
const TEACHER_PRIMARY = ["/teacher", "/teacher/students", "/teacher/library", "/teacher/exams"];

const STUDENT_GROUPS: Group[] = [
  { title: "Overview", items: [{ href: "/student", label: "Home", icon: Home }] },
  { title: "Learn", items: [
    { href: "/student/batches", label: "My Batches", icon: Users },
    { href: "/student/syllabus", label: "Syllabus", icon: ListTree },
    { href: "/student/learning", label: "My Learning", icon: Bookmark },
    { href: "/student/library", label: "My Notes", icon: BookOpen },
  ] },
  { title: "Practice", items: [
    { href: "/student/exams", label: "Exams", icon: GraduationCap },
    { href: "/student/homework", label: "Homework", icon: ClipboardCheck },
    { href: "/student/results", label: "My Results", icon: Trophy },
    { href: "/student/mistakes", label: "Mistake Notebook", icon: NotebookPen },
    { href: "/student/problems", label: "Problem Box", icon: FileQuestion },
  ] },
  { title: "Account", items: [
    { href: "/student/fees", label: "Fees", icon: Wallet },
    { href: "/student/notices", label: "Notices", icon: Megaphone },
    { href: "/student/settings", label: "Settings", icon: Settings },
  ] },
];
const STUDENT_PRIMARY = ["/student", "/student/library", "/student/exams", "/student/homework"];

function isActive(path: string, item: Item, root: string) {
  if (item.href === root) return path === root;
  return (item.match ?? [item.href]).some((m) => path === m || path.startsWith(m + "/"));
}

export function Nav({ role }: { role: "teacher" | "student" }) {
  const path = usePathname();
  const [more, setMore] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const groups = role === "teacher" ? TEACHER_GROUPS : STUDENT_GROUPS;
  const items = groups.flatMap((g) => g.items);
  const primary = role === "teacher" ? TEACHER_PRIMARY : STUDENT_PRIMARY;
  const root = role === "teacher" ? "/teacher" : "/student";
  const main = items.filter((i) => primary.includes(i.href));
  const restGroups = groups.map((g) => ({ ...g, items: g.items.filter((i) => !primary.includes(i.href)) })).filter((g) => g.items.length);
  const moreActive = restGroups.some((g) => g.items.some((i) => isActive(path, i, root)));

  useEffect(() => setMore(false), [path]);
  useEffect(() => {
    try { setCollapsed(localStorage.getItem("nav-collapsed") === "1"); } catch {}
  }, []);
  useEffect(() => {
    if (!more) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMore(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [more]);
  const toggle = () => {
    setCollapsed((c) => {
      try { localStorage.setItem("nav-collapsed", c ? "0" : "1"); } catch {}
      return !c;
    });
  };

  return (
    <>
      {/* Desktop sidebar */}
      <nav aria-label="Main" className={cn("no-print glass-strong hidden shrink-0 border-y-0 border-l-0 transition-[width] duration-200 md:block", collapsed ? "w-[68px]" : "w-64")}>
        <div className="sticky top-14 flex max-h-[calc(100vh-3.5rem)] flex-col overflow-y-auto p-3">
          <div className="flex-1 space-y-4">
            {groups.map((g, gi) => (
              <div key={g.title} className={HUES[gi % HUES.length]}>
                {!collapsed && g.title !== "Overview" ? <div className="mb-1 px-3 text-[11px] font-bold uppercase tracking-wider text-[rgb(var(--c))]">{g.title}</div> : g.title !== "Overview" ? <div className="mx-3 mb-1 border-t border-line" /> : null}
                <div className="space-y-0.5">
                  {g.items.map((i) => {
                    const on = isActive(path, i, root);
                    return (
                      <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined} title={collapsed ? i.label : undefined}
                        className={cn("group relative flex min-h-[44px] items-center gap-3 rounded-2xl px-2 text-sm font-semibold transition-all", collapsed && "justify-center px-0",
                          on ? "bg-[rgb(var(--c)/0.14)] text-ink shadow-soft" : "text-ink/80 hover:bg-[rgb(var(--c)/0.09)] hover:text-ink")}>
                        <span className={cn("chip h-8 w-8", on && "chip-solid")}><i.icon size={17} aria-hidden /></span>
                        {collapsed ? <span className="sr-only">{i.label}</span> : i.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <button type="button" onClick={toggle} aria-pressed={collapsed} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="btn btn-ghost btn-sm mt-3 justify-start text-muted">
            {collapsed ? <PanelLeftOpen size={18} aria-hidden /> : <><PanelLeftClose size={18} aria-hidden /> Collapse</>}
          </button>
        </div>
      </nav>

      {/* Mobile bottom bar */}
      <nav aria-label="Main" className="no-print glass-strong fixed inset-x-0 bottom-0 z-30 border-x-0 border-b-0 pb-[env(safe-area-inset-bottom)] md:hidden">
        <ul className="mx-auto flex max-w-lg items-stretch justify-around px-1">
          {main.map((i) => {
            const on = isActive(path, i, root);
            return (
              <li key={i.href} className="flex-1">
                <Link href={i.href} aria-current={on ? "page" : undefined}
                  className={cn("flex min-h-[58px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors", on ? "text-brand" : "text-muted")}>
                  <span className={cn("hue-brand grid h-8 w-14 place-items-center rounded-full transition-all", on && "chip-solid")}><i.icon size={20} aria-hidden /></span>
                  {i.label.split(" ")[0]}
                </Link>
              </li>
            );
          })}
          <li className="flex-1">
            <button type="button" onClick={() => setMore(true)} aria-haspopup="dialog" aria-expanded={more}
              className={cn("flex min-h-[58px] w-full flex-col items-center justify-center gap-1 text-[11px] font-medium", moreActive ? "text-brand" : "text-muted")}>
              <span className={cn("hue-brand grid h-8 w-14 place-items-center rounded-full", moreActive && "chip-solid")}><MoreHorizontal size={20} aria-hidden /></span>
              More
            </button>
          </li>
        </ul>
      </nav>

      {more && (
        <div className="no-print fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="More">
          <button className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" aria-label="Close menu" onClick={() => setMore(false)} />
          <div className="sheet-in glass-strong absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-3xl border-b-0 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" aria-hidden />
            <div className="mb-2 flex items-center justify-between">
              <span className="text-lg font-semibold">More</span>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setMore(false)} aria-label="Close"><X size={18} /></button>
            </div>
            {restGroups.map((g) => (
              <div key={g.title} className={cn("mb-3", HUES[restGroups.indexOf(g) % HUES.length])}>
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">{g.title}</div>
                <div className="grid grid-cols-2 gap-2">
                  {g.items.map((i) => (
                    <Link key={i.href} href={i.href} className={cn("flex min-h-[52px] items-center gap-3 rounded-2xl border px-2.5 text-sm font-semibold", isActive(path, i, root) ? "border-[rgb(var(--c)/0.5)] bg-[rgb(var(--c)/0.14)]" : "border-line bg-surface/70")}>
                      <span className={cn("chip h-9 w-9", isActive(path, i, root) && "chip-solid")}><i.icon size={18} aria-hidden /></span>
                      {i.label}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
