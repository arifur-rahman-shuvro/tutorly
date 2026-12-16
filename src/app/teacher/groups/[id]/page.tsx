import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeacher } from "@/lib/auth";
import { Avatar, Empty, Field, Flash, PageHeader, Section, StatusBadge } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/client";
import { fmtDateTime } from "@/lib/time";
import type { PageProps } from "@/lib/utils";
import { addMembers, deleteGroup, removeMember, toggleArchive, updateGroup } from "../actions";

export const metadata = { title: "Group" };

export default async function GroupPage({ params, searchParams }: PageProps<{ id: string }>) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireTeacher();

  const { data: g } = await supabase.from("groups").select("*").eq("id", id).maybeSingle();
  if (!g) notFound();

  const [{ data: members }, { data: everyone }, { data: asg }, { count: lectures }] = await Promise.all([
    supabase.from("group_members").select("student_id, joined_at, profiles(full_name, student_code, status)").eq("group_id", id).is("left_at", null),
    supabase.from("profiles").select("id, full_name, student_code").eq("role", "student").eq("status", "active").order("full_name"),
    supabase.from("assignments").select("exam_id, exams(id, title, status, mode, window_start, window_end)").eq("group_id", id).not("exam_id", "is", null),
    supabase.from("lecture_sessions").select("id", { count: "exact", head: true }).eq("group_id", id),
  ]);

  const current = ((members ?? []) as any[]).filter((m) => m.profiles?.status === "active").sort((a, b) => a.profiles.full_name.localeCompare(b.profiles.full_name));
  const memberIds = new Set(current.map((m) => m.student_id));
  const candidates = (everyone ?? []).filter((s) => !memberIds.has(s.id));
  const exams = ((asg ?? []) as any[]).map((a) => a.exams).filter((e) => e && e.status !== "draft");

  return (
    <>
      <div className="mb-2"><Link href="/teacher/groups" className="link text-sm">← Groups</Link></div>
      <PageHeader title={g.name} subtitle={<span className="inline-flex items-center gap-2">{current.length} active students · {lectures ?? 0} lectures held {g.archived_at ? <StatusBadge status="archived" /> : null}</span>}
        actions={<Link href={`/teacher/calendar?group=${id}`} className="btn">Lecture calendar</Link>} />
      <Flash ok={sp.ok} err={sp.err} />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <Section title="Members">
            {current.length === 0 ? <Empty title="No students in this group" hint="Add students from the panel on the right." /> : (
              <ul className="card-flat divide-y divide-line">
                {current.map((m) => (
                  <li key={m.student_id} className="flex items-center gap-3 px-4 py-2.5">
                    <Avatar name={m.profiles.full_name} />
                    <Link href={`/teacher/students/${m.student_id}`} className="min-w-0 flex-1 hover:underline">
                      <div className="truncate font-medium">{m.profiles.full_name}</div>
                      <div className="text-xs text-muted">{m.profiles.student_code}</div>
                    </Link>
                    <form action={removeMember}><input type="hidden" name="id" value={id} /><input type="hidden" name="student" value={m.student_id} /><ConfirmButton message={`Remove ${m.profiles.full_name} from this group?`} className="btn-ghost">Remove</ConfirmButton></form>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Exams and leaderboards">
            {exams.length === 0 ? <Empty title="No exams assigned to this group yet" /> : (
              <ul className="card-flat divide-y divide-line">
                {exams.map((e) => (
                  <li key={e.id}><Link href={`/teacher/exams/${e.id}/results`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-sunken">
                    <div className="min-w-0"><div className="truncate font-medium">{e.title}</div><div className="text-sm text-muted">{e.window_end ? `closes ${fmtDateTime(e.window_end)}` : "self-paced"}</div></div>
                    <span className="link shrink-0 text-sm">Leaderboard</span>
                  </Link></li>
                ))}
              </ul>
            )}
          </Section>
        </div>

        <div className="space-y-4">
          <form action={addMembers} className="card space-y-3">
            <h2 className="text-lg font-semibold">Add students</h2>
            <input type="hidden" name="id" value={id} />
            {candidates.length === 0 ? <p className="text-sm text-muted">Every active student is already here.</p> : (
              <>
                <div className="max-h-64 space-y-0.5 overflow-auto rounded-lg border border-line p-1">
                  {candidates.map((s) => (
                    <label key={s.id} className="flex min-h-[38px] cursor-pointer items-center gap-2 rounded px-2 text-sm hover:bg-sunken">
                      <input type="checkbox" name="students" value={s.id} className="h-4 w-4 accent-[rgb(var(--brand))]" />
                      <span>{s.full_name}</span><span className="ml-auto text-xs text-muted">{s.student_code}</span>
                    </label>
                  ))}
                </div>
                <SubmitButton>Add selected</SubmitButton>
              </>
            )}
          </form>

          <form action={updateGroup} className="card space-y-3">
            <h2 className="text-lg font-semibold">Edit group</h2>
            <input type="hidden" name="id" value={id} />
            <Field label="Name"><input name="name" defaultValue={g.name} className="input" required maxLength={80} /></Field>
            <Field label="Description"><input name="description" defaultValue={g.description ?? ""} className="input" maxLength={300} /></Field>
            <SubmitButton>Save</SubmitButton>
          </form>

          <div className="card space-y-3">
            <h2 className="text-lg font-semibold">Archive or delete</h2>
            <form action={toggleArchive} className="space-y-2">
              <input type="hidden" name="id" value={id} /><input type="hidden" name="archive" value={g.archived_at ? "0" : "1"} />
              <p className="text-sm text-muted">{g.archived_at ? "Restore this group so it appears in pickers again." : "Archiving hides the group from pickers but keeps every exam, result and lecture record."}</p>
              <button className="btn btn-sm">{g.archived_at ? "Restore group" : "Archive group"}</button>
            </form>
            <form action={deleteGroup} className="space-y-2 border-t border-line pt-3">
              <input type="hidden" name="id" value={id} />
              <p className="text-sm text-muted">Delete is only possible when nothing was ever assigned to the group.</p>
              <ConfirmButton message="Delete this group permanently?">Delete group</ConfirmButton>
            </form>
          </div>
        </div>
      </div>
    </>
  );
}
