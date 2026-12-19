import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const TABLES = [
  "settings", "profiles", "groups", "group_members", "resources", "notices", "homework", "assignments",
  "exams", "exam_versions", "questions", "options", "question_keys", "attempts", "attempt_answers", "exam_overrides",
  "homework_submissions", "problems", "problem_replies", "lecture_sessions",
  "batch_enrollments", "teaching_days", "audit_logs", "courses", "chapters", "topics", "topic_progress", "session_topics", "session_summaries",
  "class_schedules", "attendance", "student_fees", "payments", "bank_questions", "password_reset_requests",
];

/** Full backup as JSON. Reads through the teacher's own session, so RLS applies and others get 403. */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (me?.role !== "teacher") return new NextResponse("Forbidden", { status: 403 });

  await supabase.rpc("log_audit", { p_action: "backup.export", p_entity: "backup", p_entity_id: null, p_details: {} });
  const out: Record<string, unknown> = { exported_at: new Date().toISOString(), app: "tutorly", version: 2 };
  for (const t of TABLES) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from(t).select("*").range(from, from + 999);
      if (error) return new NextResponse(`Export failed on ${t}: ${error.message}`, { status: 500 });
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    out[t] = rows;
  }
  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(out, null, 1), {
    headers: { "content-type": "application/json", "content-disposition": `attachment; filename="tutorly-backup-${stamp}.json"`, "cache-control": "no-store" },
  });
}
