"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { flash, friendly } from "@/lib/flash";

const UUID = z.string().uuid();
const STATUS = z.enum(["scheduled", "held", "cancelled", "makeup"]);
const TIME = z.string().regex(/^\d{2}:\d{2}$/);
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export async function saveLecture(formData: FormData) {
  const { supabase } = await requireTeacher();
  const group = UUID.parse(formData.get("group"));
  const date = DATE.parse(formData.get("date"));
  const back = `/teacher/calendar?group=${group}&month=${date.slice(0, 7)}`;
  const topic = String(formData.get("topic") ?? "").trim().slice(0, 160) || null;
  const note = String(formData.get("note") ?? "").trim().slice(0, 1000) || null;
  const status = STATUS.catch("held").parse(formData.get("status"));
  const startRaw = String(formData.get("start_time") ?? "");
  const start_time = TIME.safeParse(startRaw).success ? startRaw : null;
  const durRaw = Number(formData.get("duration_min"));
  const duration_min = Number.isInteger(durRaw) && durRaw >= 5 && durRaw <= 600 ? durRaw : null;
  const cancel_reason = status === "cancelled" ? String(formData.get("cancel_reason") ?? "").trim().slice(0, 200) || null : null;
  const { data, error } = await supabase.from("lecture_sessions")
    .upsert({ group_id: group, lecture_date: date, topic, note, status, start_time, duration_min, cancel_reason }, { onConflict: "group_id,lecture_date" })
    .select("id").single();
  if (error) flash(back, "err", friendly(error));
  revalidatePath("/teacher/calendar");
  revalidatePath("/student/calendar");
  if (status === "held" || status === "makeup") redirect(`/teacher/sessions/${data.id}?ok=${encodeURIComponent("Session saved. Mark attendance below.")}`);
  flash(back, "ok", status === "cancelled" ? "Class cancelled." : "Class saved.");
}

export async function removeLecture(formData: FormData) {
  const { supabase } = await requireTeacher();
  const group = UUID.parse(formData.get("group"));
  const date = DATE.parse(formData.get("date"));
  const back = `/teacher/calendar?group=${group}&month=${date.slice(0, 7)}`;
  const { error } = await supabase.from("lecture_sessions").delete().eq("group_id", group).eq("lecture_date", date);
  if (error) flash(back, "err", friendly(error));
  revalidatePath("/teacher/calendar");
  flash(back, "ok", "Lecture removed.");
}
