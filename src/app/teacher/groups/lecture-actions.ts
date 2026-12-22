"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { flash, friendly } from "@/lib/flash";
import { pushNotification } from "@/lib/push";

const UUID = z.string().uuid();

export async function createBatchLecture(formData: FormData) {
  const { supabase } = await requireTeacher();
  const group = UUID.parse(formData.get("group"));
  const path = `/teacher/groups/${group}`;
  const { data: batch } = await supabase.from("groups").select("archived_at").eq("id", group).maybeSingle();
  if (!batch || batch.archived_at) flash(path, "err", "This batch is unavailable for new lectures.");
  const p = z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid lecture date."),
    topic: z.string().trim().max(200).optional(),
  }).safeParse({ date: formData.get("date"), topic: formData.get("topic") ?? "" });
  if (!p.success) flash(path, "err", p.error.issues[0].message);
  const { error } = await supabase.from("lecture_sessions").insert({
    group_id: group, lecture_date: p.data.date, status: "scheduled", topic: p.data.topic || null,
  });
  if (error) flash(path, "err", error.code === "23505" ? "A lecture is already scheduled for this batch on that date." : friendly(error));
  revalidatePath(path);
  flash(path, "ok", "Lecture added to the batch calendar.");
}

export async function completeBatchLecture(formData: FormData) {
  const { supabase } = await requireTeacher();
  const group = UUID.parse(formData.get("group"));
  const session = UUID.parse(formData.get("session"));
  const path = `/teacher/groups/${group}`;
  const { data: sessionRow } = await supabase.from("lecture_sessions").select("group_id").eq("id", session).maybeSingle();
  if (!sessionRow || sessionRow.group_id !== group) flash(path, "err", "This lecture does not belong to the selected batch.");
  const { data, error } = await supabase.rpc("complete_batch_lecture", { p_session: session });
  if (error) {
    const message = error.message ?? "";
    const known: Record<string, string> = {
      fee_configuration_missing: "Every active student needs an individual fee or the batch needs a default fee before the 12th lecture can complete.",
      lecture_cancelled: "A cancelled lecture cannot be marked as completed.",
      lecture_in_future: "A future lecture cannot be marked as completed.",
      batch_archived: "Archived batches cannot record new completed lectures.",
      session_not_found: "This lecture could not be found.",
      not_allowed: "You are not allowed to complete this lecture.",
    };
    flash(path, "err", Object.entries(known).find(([k]) => message.includes(k))?.[1] ?? friendly(error));
  }
  const result = data as { already_completed?: boolean; cycle_started?: boolean; completed_cycle?: number; students_charged?: number; notification_ids?: string[] } | null;
  if (result?.notification_ids?.length) {
    await Promise.all(result.notification_ids.map(async (id) => {
      try { await pushNotification(id); } catch { /* In-app notification is committed; push delivery can retry independently. */ }
    }));
  }
  revalidatePath(path);
  revalidatePath("/teacher/fees");
  revalidatePath("/student/fees");
  if (result?.already_completed) flash(path, "ok", "This lecture was already counted. No duplicate charge was created.");
  if (result?.cycle_started) flash(path, "ok", `Fee cycle ${result.completed_cycle} completed. Charges generated for ${result.students_charged ?? 0} active students; the next cycle has started.`);
  flash(path, "ok", "Lecture marked as completed.");
}
