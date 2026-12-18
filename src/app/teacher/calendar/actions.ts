"use server";

import { revalidatePath } from "next/cache";
import { requireTeacher } from "@/lib/auth";
import { isValidDate } from "@/lib/teaching";

/** Marks (on=true) or unmarks (on=false) a teaching day. Idempotent, so double taps are safe. */
export async function setTeachingDay(date: string, on: boolean): Promise<{ ok: boolean; error?: string }> {
  const { supabase, user } = await requireTeacher();
  if (!isValidDate(date)) return { ok: false, error: "That date is not valid." };
  const { error } = on
    ? await supabase.from("teaching_days").upsert({ user_id: user.id, teaching_date: date }, { onConflict: "user_id,teaching_date", ignoreDuplicates: true })
    : await supabase.from("teaching_days").delete().eq("user_id", user.id).eq("teaching_date", date);
  if (error) return { ok: false, error: "Could not save. Please try again." };
  revalidatePath("/teacher");
  return { ok: true };
}
