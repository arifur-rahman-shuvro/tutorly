"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { flash, friendly } from "@/lib/flash";

const UUID = z.string().uuid();
const STATUSES = ["present", "absent", "late", "excused"] as const;

export async function saveAttendance(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("session"));
  const path = `/teacher/sessions/${id}`;
  const rows: { student_id: string; status: string; note: string | null }[] = [];
  for (const [k, v] of formData.entries()) {
    if (!k.startsWith("st_")) continue;
    const sid = k.slice(3);
    if (!UUID.safeParse(sid).success || !STATUSES.includes(v as any)) continue;
    rows.push({ student_id: sid, status: String(v), note: String(formData.get(`note_${sid}`) ?? "").trim().slice(0, 200) || null });
  }
  if (!rows.length) flash(path, "err", "Mark at least one student.");
  const { error } = await supabase.rpc("save_attendance", { p_session: id, p_rows: rows });
  if (error) flash(path, "err", friendly(error));
  revalidatePath(path);
  revalidatePath("/student/attendance");
  flash(path, "ok", `Attendance saved for ${rows.length} student${rows.length === 1 ? "" : "s"}.`);
}

/** Topics taught in this class + the summary shown to students (when published). Covered topics also count toward the batch syllabus. */
export async function saveSessionDetails(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = UUID.parse(formData.get("session"));
  const path = `/teacher/sessions/${id}`;
  const { data: sess } = await supabase.from("lecture_sessions").select("group_id, lecture_date, status").eq("id", id).maybeSingle();
  if (!sess) flash("/teacher/calendar", "err", "Session not found.");

  const topics = formData.getAll("topics").map(String).filter((t) => UUID.safeParse(t).success);
  await supabase.from("session_topics").delete().eq("session_id", id);
  if (topics.length) {
    const { error } = await supabase.from("session_topics").insert(topics.map((t) => ({ session_id: id, topic_id: t })));
    if (error) flash(path, "err", friendly(error));
    if (sess.status === "held" || sess.status === "makeup") {
      await supabase.from("topic_progress").upsert(topics.map((t) => ({ group_id: sess.group_id, topic_id: t, covered_on: sess.lecture_date })), { onConflict: "group_id,topic_id", ignoreDuplicates: true });
    }
  }
  const body = String(formData.get("summary") ?? "").trim().slice(0, 4000);
  if (body) {
    const { error } = await supabase.from("session_summaries").upsert({ session_id: id, body, published: formData.get("published") === "on", updated_at: new Date().toISOString() });
    if (error) flash(path, "err", friendly(error));
  } else {
    await supabase.from("session_summaries").delete().eq("session_id", id);
  }
  revalidatePath(path);
  revalidatePath("/student/calendar");
  revalidatePath("/student/syllabus");
  flash(path, "ok", "Session details saved.");
}

export async function addSchedule(formData: FormData) {
  const { supabase } = await requireTeacher();
  const group = UUID.parse(formData.get("group"));
  const path = `/teacher/groups/${group}`;
  const p = z.object({ weekday: z.coerce.number().int().min(0).max(6), start_time: z.string().regex(/^\d{2}:\d{2}$/), duration_min: z.coerce.number().int().min(5).max(600) })
    .safeParse({ weekday: formData.get("weekday"), start_time: formData.get("start_time"), duration_min: formData.get("duration_min") || 60 });
  if (!p.success) flash(path, "err", "Choose a day, a start time and a duration.");
  const { error } = await supabase.from("class_schedules").insert({ group_id: group, ...p.data });
  if (error) flash(path, "err", friendly(error));
  revalidatePath(path);
  flash(path, "ok", "Weekly class added.");
}

export async function removeSchedule(formData: FormData) {
  const { supabase } = await requireTeacher();
  const group = UUID.parse(formData.get("group"));
  const id = UUID.parse(formData.get("id"));
  const { error } = await supabase.from("class_schedules").delete().eq("id", id).eq("group_id", group);
  if (error) flash(`/teacher/groups/${group}`, "err", friendly(error));
  revalidatePath(`/teacher/groups/${group}`);
  flash(`/teacher/groups/${group}`, "ok", "Weekly class removed.");
}

export async function generateSessions(formData: FormData) {
  const { supabase } = await requireTeacher();
  const group = UUID.parse(formData.get("group"));
  const path = `/teacher/groups/${group}`;
  const from = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
  const to = new Date(Date.now() + 27 * 86400000).toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
  const { data, error } = await supabase.rpc("generate_sessions", { p_group: group, p_from: from, p_to: to });
  if (error) flash(path, "err", friendly(error));
  revalidatePath("/teacher/calendar");
  revalidatePath("/student/calendar");
  flash(path, "ok", `${data ?? 0} upcoming class${data === 1 ? "" : "es"} created for the next 4 weeks.`);
}
