import { requireStudent } from "@/lib/auth";
import { Empty, PageHeader, Section } from "@/components/ui";
import { fmtDate } from "@/lib/time";

export const metadata = { title: "My batches" };

const EVENT: Record<string, string> = { joined: "Joined", left: "Left", transferred_in: "Moved in", transferred_out: "Moved out" };

export default async function MyBatches() {
  const { supabase, user } = await requireStudent();
  const [{ data: current }, { data: history }] = await Promise.all([
    supabase.from("group_members").select("group_id, joined_at, groups(id, name, subject, schedule_note, starts_on, ends_on, archived_at)").eq("student_id", user.id).is("left_at", null),
    supabase.from("batch_enrollments").select("id, event, at, groups(name)").eq("student_id", user.id).order("at", { ascending: false }).limit(50),
  ]);
  const rows = ((current ?? []) as any[]).filter((m) => m.groups);
  return (
    <>
      <PageHeader title="My batches" subtitle="The classes you are enrolled in." />
      {rows.length === 0 ? <Empty title="You are not in a batch yet" hint="Your teacher will add you." /> : (
        <div className="grid gap-3 sm:grid-cols-2">
          {rows.map((m) => (
            <div key={m.group_id} className="card">
              <div className="font-serif text-lg font-semibold">{m.groups.name}</div>
              {m.groups.subject ? <div className="text-sm text-muted">{m.groups.subject}</div> : null}
              {m.groups.schedule_note ? <div className="mt-2 text-sm">🗓 {m.groups.schedule_note}</div> : null}
              <div className="mt-2 text-xs text-muted">
                Joined {fmtDate(m.joined_at)}
                {m.groups.starts_on ? ` · batch ${fmtDate(m.groups.starts_on)}` : ""}{m.groups.ends_on ? ` to ${fmtDate(m.groups.ends_on)}` : ""}
              </div>
            </div>
          ))}
        </div>
      )}
      {(history ?? []).length > 0 && (
        <Section title="Batch history">
          <ul className="card-flat divide-y divide-line text-sm">
            {((history ?? []) as any[]).map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-3 px-4 py-2">
                <span className="min-w-0 truncate"><b>{h.groups?.name ?? "Batch"}</b> <span className="text-muted">{EVENT[h.event] ?? h.event}</span></span>
                <span className="shrink-0 text-xs text-muted">{fmtDate(h.at)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
