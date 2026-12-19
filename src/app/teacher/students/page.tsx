import Link from "next/link";
import { Plus, Upload } from "lucide-react";
import { requireTeacher } from "@/lib/auth";
import { Avatar, Empty, Flash, PageHeader, Pagination, StatusBadge } from "@/components/ui";
import { StudentsTabs } from "@/components/tabs";
import type { Search } from "@/lib/utils";

export const metadata = { title: "Students" };

export default async function StudentsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase } = await requireTeacher();
  const status = sp.status ?? "active";
  const q = (sp.q ?? "").trim().toLowerCase();

  const [{ data: students }, { data: members }, { data: groups }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, student_code, phone, status").eq("role", "student").order("full_name"),
    supabase.from("group_members").select("student_id, group_id").is("left_at", null),
    supabase.from("groups").select("id, name").is("archived_at", null).order("name"),
  ]);
  const gname = new Map((groups ?? []).map((g) => [g.id, g.name]));
  const byStudent = new Map<string, string[]>();
  for (const m of members ?? []) if (gname.has(m.group_id)) byStudent.set(m.student_id, [...(byStudent.get(m.student_id) ?? []), m.group_id]);

  const counts = { active: 0, inactive: 0, removed: 0 };
  for (const s of students ?? []) counts[s.status as keyof typeof counts]++;

  const rows = (students ?? []).filter((s) => {
    if (status !== "all" && s.status !== status) return false;
    if (sp.group && !(byStudent.get(s.id) ?? []).includes(sp.group)) return false;
    if (q && !`${s.full_name} ${s.student_code} ${s.phone ?? ""}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const PAGE = 25;
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const shownRows = rows.slice((page - 1) * PAGE, page * PAGE);
  const qs = (p: number) => { const u = new URLSearchParams(); if (sp.status) u.set("status", sp.status); if (sp.group) u.set("group", sp.group); if (sp.q) u.set("q", sp.q); u.set("page", String(p)); return `/teacher/students?${u}`; };

  const tab = (key: string, label: string, n?: number) => (
    <Link key={key} href={`/teacher/students?status=${key}${sp.group ? `&group=${sp.group}` : ""}`} className={`btn btn-sm ${status === key ? "btn-primary" : ""}`}>
      {label}{n != null ? ` (${n})` : ""}
    </Link>
  );

  return (
    <>
      <StudentsTabs active="students" />
      <PageHeader
        title="Students"
        actions={<>
          <Link href="/teacher/students/bulk" className="btn"><Upload size={16} /> Add many</Link>
          <Link href="/teacher/students/new" className="btn btn-primary"><Plus size={16} /> Add student</Link>
        </>}
      />
      <Flash ok={sp.ok} err={sp.err} />

      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <input type="hidden" name="status" value={status} />
        <input name="q" defaultValue={sp.q} className="input max-w-xs" placeholder="Search name, ID or phone" aria-label="Search students" />
        <select name="group" defaultValue={sp.group ?? ""} className="input max-w-[12rem]" aria-label="Filter by group">
          <option value="">All groups</option>
          {(groups ?? []).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        <button className="btn">Filter</button>
      </form>
      <div className="mb-4 flex flex-wrap gap-2">
        {tab("active", "Active", counts.active)}
        {tab("inactive", "Inactive", counts.inactive)}
        {counts.removed > 0 && tab("removed", "Former", counts.removed)}
      </div>

      {rows.length === 0 ? (
        <Empty title="No students here" hint={students?.length ? "Try a different filter." : "Add your first student, or paste a whole class at once."}
          action={<Link href="/teacher/students/new" className="btn btn-primary">Add student</Link>} />
      ) : (
        <div className="card-flat overflow-hidden">
          <ul className="divide-y divide-line">
            {shownRows.map((s) => (
              <li key={s.id}>
                <Link href={`/teacher/students/${s.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-sunken">
                  <Avatar name={s.full_name} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{s.full_name}</div>
                    <div className="truncate text-sm text-muted">
                      {s.student_code}{(byStudent.get(s.id) ?? []).length ? " · " + (byStudent.get(s.id) ?? []).map((g) => gname.get(g)).join(", ") : ""}
                    </div>
                  </div>
                  {s.status !== "active" ? <StatusBadge status={s.status} /> : null}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Pagination page={page} pages={pages} hrefFor={qs} />
    </>
  );
}
