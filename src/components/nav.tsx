"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BarChart3, Bookmark, BookOpen, CalendarDays, Database, ClipboardCheck, FileQuestion, GraduationCap, Home, Library, ListTree, Megaphone,
  MessageCircleQuestion, MoreHorizontal, Settings, Trophy, UserCheck, Users, Wallet, X, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Item = { href: string; label: string; icon: LucideIcon; match?: string[] };

const TEACHER: Item[] = [
  { href: "/teacher", label: "Today", icon: Home },
  { href: "/teacher/students", label: "Students & Batches", icon: Users, match: ["/teacher/students", "/teacher/groups"] },
  { href: "/teacher/curriculum", label: "Curriculum", icon: ListTree },
  { href: "/teacher/library", label: "Notes & Library", icon: Library },
  { href: "/teacher/exams", label: "Quiz & Exams", icon: GraduationCap },
  { href: "/teacher/bank", label: "Question Bank", icon: Database },
  { href: "/teacher/reports", label: "Reports", icon: BarChart3 },
  { href: "/teacher/results", label: "Results", icon: Trophy },
  { href: "/teacher/problems", label: "Problem Box", icon: MessageCircleQuestion },
  { href: "/teacher/homework", label: "Homework", icon: ClipboardCheck },
  { href: "/teacher/calendar", label: "Class Calendar", icon: CalendarDays, match: ["/teacher/calendar", "/teacher/sessions"] },
  { href: "/teacher/attendance", label: "Attendance", icon: UserCheck },
  { href: "/teacher/fees", label: "Fees", icon: Wallet, match: ["/teacher/fees"] },
  { href: "/teacher/notices", label: "Notices", icon: Megaphone },
  { href: "/teacher/settings", label: "Settings", icon: Settings },
];
const TEACHER_PRIMARY = ["/teacher", "/teacher/students", "/teacher/library", "/teacher/exams"];

const STUDENT: Item[] = [
  { href: "/student", label: "Home", icon: Home },
  { href: "/student/batches", label: "My Batches", icon: Users },
  { href: "/student/syllabus", label: "Syllabus", icon: ListTree },
  { href: "/student/learning", label: "My Learning", icon: Bookmark },
  { href: "/student/library", label: "My Notes", icon: BookOpen },
  { href: "/student/exams", label: "Quiz & Exams", icon: GraduationCap },
  { href: "/student/homework", label: "Homework", icon: ClipboardCheck },
  { href: "/student/problems", label: "Problem Box", icon: FileQuestion },
  { href: "/student/fees", label: "Fees", icon: Wallet },
  { href: "/student/notices", label: "Notices", icon: Megaphone },
  { href: "/student/results", label: "My Results", icon: Trophy },
  { href: "/student/calendar", label: "Class Calendar", icon: CalendarDays },
  { href: "/student/attendance", label: "Attendance", icon: UserCheck },
  { href: "/student/settings", label: "Settings", icon: Settings },
];
const STUDENT_PRIMARY = ["/student", "/student/library", "/student/exams", "/student/homework"];

function isActive(path: string, item: Item, root: string) {
  if (item.href === root) return path === root;
  return (item.match ?? [item.href]).some((m) => path === m || path.startsWith(m + "/"));
}

export function Nav({ role }: { role: "teacher" | "student" }) {
  const path = usePathname();
  const [more, setMore] = useState(false);
  const items = role === "teacher" ? TEACHER : STUDENT;
  const primary = role === "teacher" ? TEACHER_PRIMARY : STUDENT_PRIMARY;
  const root = role === "teacher" ? "/teacher" : "/student";
  const main = items.filter((i) => primary.includes(i.href));
  const rest = items.filter((i) => !primary.includes(i.href));
  const moreActive = rest.some((i) => isActive(path, i, root));

  useEffect(() => setMore(false), [path]);

  return (
    <>
      {/* Desktop sidebar */}
      <nav aria-label="Main" className="no-print hidden w-60 shrink-0 border-r border-line bg-surface md:block">
        <div className="sticky top-14 space-y-0.5 p-3">
          {items.map((i) => {
            const on = isActive(path, i, root);
            return (
              <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined}
                className={cn("flex min-h-[40px] items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors", on ? "bg-brand/12 text-brand" : "text-ink hover:bg-sunken")}>
                <i.icon size={18} aria-hidden />
                {i.label}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Mobile bottom bar */}
      <nav aria-label="Main" className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <ul className="mx-auto flex max-w-lg items-stretch justify-around">
          {main.map((i) => {
            const on = isActive(path, i, root);
            return (
              <li key={i.href} className="flex-1">
                <Link href={i.href} aria-current={on ? "page" : undefined}
                  className={cn("flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium", on ? "text-brand" : "text-muted")}>
                  <i.icon size={21} aria-hidden />
                  {i.label.split(" ")[0]}
                </Link>
              </li>
            );
          })}
          <li className="flex-1">
            <button type="button" onClick={() => setMore(true)} aria-haspopup="dialog" aria-expanded={more}
              className={cn("flex min-h-[56px] w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium", moreActive ? "text-brand" : "text-muted")}>
              <MoreHorizontal size={21} aria-hidden />
              More
            </button>
          </li>
        </ul>
      </nav>

      {more && (
        <div className="no-print fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="More">
          <button className="absolute inset-0 bg-black/40" aria-label="Close menu" onClick={() => setMore(false)} />
          <div className="fade-in absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-line bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-serif text-lg font-semibold">More</span>
              <button className="btn btn-ghost btn-sm" onClick={() => setMore(false)} aria-label="Close"><X size={18} /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {rest.map((i) => (
                <Link key={i.href} href={i.href} className={cn("flex min-h-[48px] items-center gap-3 rounded-lg border px-3 text-sm font-medium", isActive(path, i, root) ? "border-brand bg-brand/10 text-brand" : "border-line")}>
                  <i.icon size={18} aria-hidden />
                  {i.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
