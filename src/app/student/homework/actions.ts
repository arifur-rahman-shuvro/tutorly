"use server";

import { z } from "zod";
import { requireStudent } from "@/lib/auth";
import { flash, friendly } from "@/lib/flash";
import { uploadImage } from "@/lib/images";

const UUID = z.string().uuid();

export async function submitHomework(formData: FormData) {
  const { supabase, user } = await requireStudent();
  const id = UUID.parse(formData.get("homework"));
  const back = `/student/homework/${id}`;
  const body = z.string().max(8000).parse(String(formData.get("body") ?? ""));
  const drive = String(formData.get("drive_url") ?? "").trim();
  if (drive && !/^https:\/\/(drive|docs)\.google\.com\//i.test(drive)) flash(back, "err", "Use a Google Drive or Docs link.");
  const paths: string[] = [];
  const up = await uploadImage(supabase, user.id, formData.get("image"));
  if (up.error) flash(back, "err", up.error);
  if (up.path) paths.push(up.path);
  const { error } = await supabase.rpc("submit_homework", { p_homework: id, p_body: body, p_images: paths, p_drive_url: drive || null });
  if (error) flash(back, "err", friendly(error));
  flash(back, "ok", "Submitted. Your teacher will review it.");
}
