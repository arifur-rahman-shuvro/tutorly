"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { flash, friendly } from "@/lib/flash";
import { syncAssignments } from "@/lib/assign";
import { fromLocalInput } from "@/lib/time";

const schema = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(160),
  body: z.string().trim().max(4000).optional().transform((v) => v || null),
  link_url: z.string().trim().max(500).optional().transform((v) => v || null)
    .refine((v) => v === null || /^https:\/\/[^\s]+$/i.test(v), "The link must start with https://"),
});

export async function saveNotice(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = String(formData.get("id") || "");
  const back = id ? `/teacher/notices/${id}` : "/teacher/notices/new";
  const p = schema.safeParse({ title: formData.get("title"), body: formData.get("body") || undefined, link_url: formData.get("link_url") || undefined });
  if (!p.success) flash(back, "err", p.error.issues[0].message);

  const row = { ...p.data, pinned: formData.get("pinned") === "on", publish_at: fromLocalInput(formData.get("publish_at")) ?? new Date().toISOString() };
  let itemId = id;
  if (id) {
    const { error } = await supabase.from("notices").update(row).eq("id", id);
    if (error) flash(back, "err", friendly(error));
  } else {
    const { data, error } = await supabase.from("notices").insert(row).select("id").single();
    if (error) flash(back, "err", friendly(error));
    itemId = data!.id;
  }
  const sync = await syncAssignments(supabase, "notice_id", itemId, formData.getAll("targets"));
  if (sync.error) flash(`/teacher/notices/${itemId}`, "err", sync.error);
  revalidatePath("/", "layout");
  flash("/teacher/notices", "ok", `Notice “${p.data.title}” saved.`);
}

export async function deleteNotice(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = z.string().uuid().parse(formData.get("id"));
  const { error } = await supabase.from("notices").delete().eq("id", id);
  if (error) flash(`/teacher/notices/${id}`, "err", friendly(error));
  revalidatePath("/", "layout");
  redirect("/teacher/notices?ok=" + encodeURIComponent("Notice deleted."));
}

export async function togglePin(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = z.string().uuid().parse(formData.get("id"));
  await supabase.from("notices").update({ pinned: formData.get("pin") === "1" }).eq("id", id);
  revalidatePath("/", "layout");
  const next = String(formData.get("next") || "");
  redirect(next === "/teacher" ? next : "/teacher/notices");
}
