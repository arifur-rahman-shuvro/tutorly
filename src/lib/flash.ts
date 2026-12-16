import { redirect } from "next/navigation";

/** Redirect to `path` with a one-shot success (ok) or error (err) banner. Never returns. */
export function flash(path: string, kind: "ok" | "err", message: string): never {
  const [base, query = ""] = path.split("?");
  const params = new URLSearchParams(query);
  params.delete("ok");
  params.delete("err");
  params.set(kind, message.slice(0, 200));
  redirect(`${base}?${params.toString()}`);
}

/** Turn a Postgres/Supabase error into a short human message. */
export function friendly(error: { message?: string; code?: string } | null | undefined): string {
  const m = error?.message ?? "Something went wrong.";
  const known: Record<string, string> = {
    not_allowed: "You are not allowed to do that.",
    not_started: "This exam has not started yet.",
    attempt_limit: "You have used all your attempts.",
    no_questions: "This exam has no questions yet.",
    not_found: "Not found.",
    deadline_passed: "The deadline has passed.",
    resubmit_not_allowed: "Resubmission is not allowed for this homework.",
    empty_submission: "Write something or attach an image first.",
    images_not_allowed: "Images are not enabled for this homework.",
    bad_image_path: "Invalid image.",
  };
  for (const k of Object.keys(known)) if (m.includes(k)) return known[k];
  if (error?.code === "23505") return "That already exists.";
  if (error?.code === "23503") return "That item is still in use elsewhere.";
  if (error?.code === "42501") return "You do not have permission to do that.";
  return m;
}
