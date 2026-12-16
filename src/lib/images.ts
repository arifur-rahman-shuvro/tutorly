import type { SupabaseClient } from "@supabase/supabase-js";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 1024 * 1024; // matches the bucket limit; the browser compresses to ~300 KB first

/** Upload one image into `<folderId>/...` of the private bucket. Returns the object path. */
export async function uploadImage(
  supabase: SupabaseClient,
  folderId: string,
  file: FormDataEntryValue | null,
): Promise<{ path?: string; error?: string }> {
  if (!(file instanceof File) || file.size === 0) return {};
  if (!ALLOWED.has(file.type)) return { error: "Only JPEG, PNG or WebP images are allowed." };
  if (file.size > MAX_BYTES) return { error: "Image is too large (max 1 MB after compression)." };
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${folderId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("attachments").upload(path, file, { contentType: file.type, upsert: false });
  if (error) return { error: "Could not upload the image. Try a smaller one." };
  return { path };
}

/** Short-lived signed URLs, generated with the viewer's own session so storage RLS applies. */
export async function signedUrls(supabase: SupabaseClient, paths: (string | null | undefined)[]) {
  const clean = paths.filter((p): p is string => !!p);
  const map: Record<string, string> = {};
  if (!clean.length) return map;
  const { data } = await supabase.storage.from("attachments").createSignedUrls(clean, 600);
  for (const d of data ?? []) if (d.path && d.signedUrl) map[d.path] = d.signedUrl;
  return map;
}
