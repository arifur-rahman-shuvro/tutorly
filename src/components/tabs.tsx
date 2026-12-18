import Link from "next/link";

export function StudentsTabs({ active }: { active: "students" | "groups" }) {
  const tab = (key: string, href: string, label: string) => (
    <Link href={href} aria-current={active === key ? "page" : undefined}
      className="tab px-4">
      {label}
    </Link>
  );
  return (
    <div className="tabs mb-4" role="navigation" aria-label="Students and batches">
      {tab("students", "/teacher/students", "Students")}
      {tab("groups", "/teacher/groups", "Batches")}
    </div>
  );
}
