import Link from "next/link";
import { cn } from "@/lib/utils";

export function StudentsTabs({ active }: { active: "students" | "groups" }) {
  const tab = (key: string, href: string, label: string) => (
    <Link href={href} aria-current={active === key ? "page" : undefined}
      className={cn("rounded-lg px-4 py-2 text-sm font-medium", active === key ? "bg-brand text-brand-ink" : "text-muted hover:bg-sunken")}>
      {label}
    </Link>
  );
  return (
    <div className="mb-4 inline-flex gap-1 rounded-xl border border-line bg-surface p-1" role="navigation" aria-label="Students and batches">
      {tab("students", "/teacher/students", "Students")}
      {tab("groups", "/teacher/groups", "Batches")}
    </div>
  );
}
