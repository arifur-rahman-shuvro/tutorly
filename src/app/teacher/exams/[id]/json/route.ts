import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { loadExamQuestions } from "@/lib/exam-questions";
import { toLearivo } from "@/lib/learivo";

export const dynamic = "force-dynamic";

/** Questions as a Learivo import file (also readable by Tutorly's own bank import). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (me?.role !== "teacher") return new NextResponse("Forbidden", { status: 403 });
  const data = await loadExamQuestions(supabase, id);
  if (!data) return new NextResponse("Not found", { status: 404 });
  const body = toLearivo(data.questions, { subject: data.exam.subject, chapter: data.exam.topic, examName: data.exam.title });
  const safe = data.exam.title.replace(/[^\p{L}\p{N} _-]/gu, "").trim().replace(/\s+/g, "-") || "exam";
  return new NextResponse(body, {
    headers: { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="${safe}-learivo.json"`, "cache-control": "no-store" },
  });
}
