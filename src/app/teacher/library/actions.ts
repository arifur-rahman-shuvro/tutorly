"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { flash, friendly } from "@/lib/flash";
import { parseDriveUrl } from "@/lib/drive";
import { syncAssignments } from "@/lib/assign";

const schema = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(160),
  subject: z.string().trim().max(80).optional().transform((v) => v || null),
  topic: z.string().trim().max(120).optional().transform((v) => v || null),
  kind: z.enum(["pdf", "document", "video", "other"]),
  description: z.string().trim().max(1000).optional().transform((v) => v || null),
});

export async function saveResource(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = String(formData.get("id") || "");
  const back = id ? `/teacher/library/${id}` : "/teacher/library/new";

  const p = schema.safeParse({
    title: formData.get("title"), subject: formData.get("subject") || undefined, topic: formData.get("topic") || undefined,
    kind: formData.get("kind"), description: formData.get("description") || undefined,
  });
  if (!p.success) flash(back, "err", p.error.issues[0].message);
  const drive = parseDriveUrl(String(formData.get("drive_url") ?? ""));
  if (!drive.ok) flash(back, "err", drive.error);

  const row = { ...p.data, drive_url: drive.url };
  let itemId = id;
  if (id) {
    const { error } = await supabase.from("resources").update(row).eq("id", id);
    if (error) flash(back, "err", friendly(error));
  } else {
    const { data, error } = await supabase.from("resources").insert(row).select("id").single();
    if (error) flash(back, "err", friendly(error));
    itemId = data!.id;
  }
  const sync = await syncAssignments(supabase, "resource_id", itemId, formData.getAll("targets"));
  if (sync.error) flash(`/teacher/library/${itemId}`, "err", sync.error);

  revalidatePath("/teacher/library");
  const note = drive.warning ? ` ${drive.warning}` : "";
  flash("/teacher/library", "ok", `Saved “${p.data.title}”.${note}`);
}

export async function deleteResource(formData: FormData) {
  const { supabase } = await requireTeacher();
  const id = z.string().uuid().parse(formData.get("id"));
  const { error } = await supabase.from("resources").delete().eq("id", id);
  if (error) flash(`/teacher/library/${id}`, "err", friendly(error));
  revalidatePath("/teacher/library");
  redirect("/teacher/library?ok=" + encodeURIComponent("Resource removed. The file in your Drive is untouched."));
}
