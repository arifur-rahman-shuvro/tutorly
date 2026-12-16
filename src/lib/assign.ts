import type { SupabaseClient } from "@supabase/supabase-js";

export type ItemColumn = "resource_id" | "exam_id" | "homework_id" | "notice_id";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Target = { target_type: "all" | "group" | "student"; group_id: string | null; student_id: string | null };

function parseTargets(values: FormDataEntryValue[]): Target[] {
  const out: Target[] = [];
  const seen = new Set<string>();
  for (const v of values) {
    const s = String(v);
    if (seen.has(s)) continue;
    seen.add(s);
    if (s === "all") out.push({ target_type: "all", group_id: null, student_id: null });
    else if (s.startsWith("group:") && UUID.test(s.slice(6))) out.push({ target_type: "group", group_id: s.slice(6), student_id: null });
    else if (s.startsWith("student:") && UUID.test(s.slice(8))) out.push({ target_type: "student", group_id: null, student_id: s.slice(8) });
  }
  return out;
}

const keyOf = (t: Target) => `${t.target_type}:${t.group_id ?? t.student_id ?? ""}`;

/**
 * Make an item's assignment rows match the submitted picker values.
 * Only changed rows are written, so students who already had access are not notified again.
 */
export async function syncAssignments(
  supabase: SupabaseClient,
  column: ItemColumn,
  itemId: string,
  values: FormDataEntryValue[],
): Promise<{ error?: string }> {
  const desired = parseTargets(values);
  const { data: existing, error: e1 } = await supabase.from("assignments").select("id, target_type, group_id, student_id").eq(column, itemId);
  if (e1) return { error: e1.message };

  const have = new Map((existing ?? []).map((r) => [keyOf(r as Target), r.id as string]));
  const want = new Set(desired.map(keyOf));

  const removeIds = [...have.entries()].filter(([k]) => !want.has(k)).map(([, id]) => id);
  if (removeIds.length) {
    const { error } = await supabase.from("assignments").delete().in("id", removeIds);
    if (error) return { error: error.message };
  }
  const add = desired.filter((t) => !have.has(keyOf(t))).map((t) => ({ ...t, [column]: itemId }));
  if (add.length) {
    const { error } = await supabase.from("assignments").insert(add);
    if (error) return { error: error.message };
  }
  return {};
}
