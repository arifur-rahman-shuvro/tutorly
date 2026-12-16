"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { flash, friendly } from "@/lib/flash";

const UUID = z.string().uuid();
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export async function saveLecture(formData: FormData) {
  const { supabase } = await requireTeacher();
  const group = UUID.parse(formData.get("group"));
  const date = DATE.parse(formData.get("date"));
  const back = `/teacher/calendar?group=${group}&month=${date.slice(0, 7)}`;
  const topic = String(formData.get("topic") ?? "").trim().slice(0, 160) || null;
  const note = String(formData.get("note") ?? "").trim().slice(0, 1000) || null;
  const { error } = await supabase.from("lecture_sessions").upsert({ group_id: group, lecture_date: date, topic, note }, { onConflict: "group_id,lecture_date" });
  if (error) flash(back, "err", friendly(error));
  revalidatePath("/teacher/calendar");
  flash(back, "ok", "Lecture marked.");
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
