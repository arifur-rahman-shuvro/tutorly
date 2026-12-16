import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { totalsByVersion } from "@/lib/data";
import { pickCounted, rankRows } from "@/lib/results";
import { toCsv } from "@/lib/utils";

export const dynamic = "force-dynamic";

/** CSV of the counted result per student, plus assigned students who have not submitted. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (me?.role !== "teacher") return new NextResponse("Forbidden", { status: 403 });

  const { data: exam } = await supabase.from("exams").select("title, count_policy").eq("id", id).maybeSingle();
  if (!exam) return new NextResponse("Not found", { status: 404 });

  const [{ data: roster }, { data: atts }] = await Promise.all([
    supabase.rpc("exam_roster", { p_exam: id }),
    supabase.from("attempts").select("id, student_id, version_id, score, correct, wrong, skipped, time_taken_s, started_at, mode").eq("exam_id", id).eq("status", "submitted").neq("mode", "practice"),
  ]);
  const attempts = atts ?? [];
  const ids = [...new Set(attempts.map((a) => a.student_id))];
  const { data: people } = ids.length ? await supabase.from("profiles").select("id, full_name, student_code").in("id", ids) : { data: [] };
  const who = new Map((people ?? []).map((p) => [p.id, p]));
  const totals = await totalsByVersion(supabase, attempts.map((a) => a.version_id));

  const ranked = rankRows([...pickCounted(attempts, exam.count_policy).values()]);
  const rows: unknown[][] = [["Rank", "Student ID", "Name", "Score", "Total marks", "Percent", "Correct", "Wrong", "Skipped", "Time taken (s)", "Status"]];
  for (const r of ranked) {
    const p = who.get(r.student_id);
    const t = totals[r.version_id] ?? 0;
    rows.push([r.rank, p?.student_code ?? "", p?.full_name ?? "", r.score, t, t ? Math.round((Number(r.score) / t) * 1000) / 10 : "", r.correct, r.wrong, r.skipped, r.time_taken_s, "Submitted"]);
  }
  const done = new Set(ranked.map((r) => r.student_id));
  for (const r of (roster ?? []).filter((x: any) => !done.has(x.student_id))) rows.push(["", r.student_code, r.full_name, "", "", "", "", "", "", "", "Not submitted"]);

  const safe = exam.title.replace(/[^\p{L}\p{N} ._-]/gu, "").trim().slice(0, 60) || "exam";
  return new NextResponse(toCsv(rows), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${safe} results.csv"`, "cache-control": "no-store" } });
}
