import type { SupabaseClient } from "@supabase/supabase-js";
import type { Row } from "@/lib/auth";

/** Total marks per exam version. */
export async function totalsByVersion(supabase: SupabaseClient, versionIds: string[]) {
  const map: Record<string, number> = {};
  const ids = [...new Set(versionIds)];
  if (!ids.length) return map;
  const { data } = await supabase.from("questions").select("version_id, marks").in("version_id", ids);
  for (const q of data ?? []) map[q.version_id] = (map[q.version_id] ?? 0) + Number(q.marks);
  return map;
}

export async function activeStudents(supabase: SupabaseClient) {
  const { data } = await supabase
    .from("profiles").select("id, full_name, student_code, phone, guardian_phone, status, created_at")
    .eq("role", "student").eq("status", "active").order("full_name");
  return (data ?? []) as Row[];
}

export async function groupsWithCounts(supabase: SupabaseClient, includeArchived = false) {
  let q = supabase.from("groups").select("id, name, description, subject, schedule_note, archived_at, created_at").order("name");
  if (!includeArchived) q = q.is("archived_at", null);
  const [{ data: groups }, { data: members }] = await Promise.all([
    q,
    supabase.from("group_members").select("group_id, student_id, profiles!inner(status)").is("left_at", null).eq("profiles.status", "active"),
  ]);
  const counts: Record<string, number> = {};
  for (const m of members ?? []) counts[m.group_id] = (counts[m.group_id] ?? 0) + 1;
  return ((groups ?? []) as Row[]).map((g): Row => ({ ...g, count: counts[g.id] ?? 0 }));
}

/** Picker props shared by notes, notices, exams and homework forms. */
export async function pickerData(supabase: SupabaseClient) {
  const [groups, students] = await Promise.all([groupsWithCounts(supabase), activeStudents(supabase)]);
  return {
    groups: groups.map((g) => ({ id: g.id as string, name: g.name as string, count: g.count as number })),
    students: students.map((s) => ({ id: s.id as string, name: s.full_name as string, code: (s.student_code ?? "") as string })),
  };
}

/** Existing picker selection for an item, e.g. ["group:<id>", "student:<id>"]. */
export async function selectedTargets(supabase: SupabaseClient, column: string, itemId: string) {
  const { data } = await supabase.from("assignments").select("target_type, group_id, student_id").eq(column, itemId);
  return (data ?? []).map((a) => (a.target_type === "all" ? "all" : a.target_type === "group" ? `group:${a.group_id}` : `student:${a.student_id}`));
}

/** Readable summary of who an item is assigned to. */
export async function targetSummaries(supabase: SupabaseClient, column: string, ids: string[]) {
  const out: Record<string, string> = {};
  if (!ids.length) return out;
  const { data } = await supabase
    .from("assignments")
    .select(`${column}, target_type, group_id, student_id, groups(name), profiles(full_name)`)
    .in(column, ids);
  const per: Record<string, string[]> = {};
  for (const a of (data ?? []) as Row[]) {
    const id = a[column] as string;
    const label = a.target_type === "all" ? "All students" : a.target_type === "group" ? a.groups?.name ?? "Group" : a.profiles?.full_name ?? "Student";
    (per[id] ??= []).push(label);
  }
  for (const id of ids) {
    const list = per[id] ?? [];
    out[id] = list.length === 0 ? "Not assigned" : list.length <= 3 ? list.join(", ") : `${list.slice(0, 2).join(", ")} +${list.length - 2} more`;
  }
  return out;
}

export function generatePassword(len = 8) {
  // No 0/O/1/l/I so passwords can be read out or copied from paper without mistakes.
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(len));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}
