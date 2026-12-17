import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeacher } from "@/lib/auth";
import { PrintButton } from "@/components/client";
import { totalsByVersion } from "@/lib/data";
import { fmtDate, todayDhaka } from "@/lib/time";
import { pct, taka, type PageProps } from "@/lib/utils";

export const metadata = { title: "Progress report" };

export default async function StudentReport({ params }: PageProps<{ id: string }>) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireTeacher();
  const { data: s } = await supabase.from("profiles").select("full_name, student_code, status").eq("id", id).eq("role", "student").maybeSingle();
  if (!s) notFound();

  const [{ data: mem }, { data: att }, { data: attempts }, { data: subs }, { data: dues }, { data: groups }] = await Promise.all([
    supabase.from("group_members").select("group_id").eq("student_id", id).is("left_at", null),
    supabase.from("attendance").select("status").eq("student_id", id).limit(2000),
    supabase.from("attempts").select("version_id, score, mode, submitted_at, exams(title)").eq("student_id", id).eq("status", "submitted").order("submitted_at", { ascending: false }).limit(200),
    supabase.from("homework_submissions").select("homework_id, marks, is_late, status, homework(title, max_marks)").eq("student_id", id).order("created_at", { ascending: false }).limit(200),
    supabase.rpc("fee_dues", { p_group: null }),
    supabase.from("groups").select("id, name"),
  ]);
  const gname = new Map((groups ?? []).map((g) => [g.id, g.name]));
  const c = { present: 0, late: 0, absent: 0, excused: 0 } as Record<string, number>;
  for (const a of att ?? []) c[a.status]++;
  const counted = c.present + c.late + c.absent;
  const attPct = counted ? Math.round(((c.present + c.late) / counted) * 100) : null;

  const graded = (attempts ?? []).filter((a) => a.mode !== "practice");
  const totals = await totalsByVersion(supabase, graded.map((a) => a.version_id));
  const rows = graded.slice(0, 15).map((a: any) => ({ title: a.exams?.title ?? "Exam", date: a.submitted_at, p: pct(Number(a.score), totals[a.version_id] ?? 0) }));
  const avg = graded.length ? Math.round(graded.map((a) => pct(Number(a.score), totals[a.version_id] ?? 0)).reduce((x, y) => x + y, 0) / graded.length) : null;

  const hwSubs = new Map<string, any>();
  for (const h of subs ?? []) if (!hwSubs.has(h.homework_id)) hwSubs.set(h.homework_id, h);
  const myDues = ((dues ?? []) as any[]).filter((d) => d.student_id === id);

  return (
    <div>
      <div className="no-print mb-4 flex gap-2"><Link href={`/teacher/students/${id}`} className="btn btn-ghost btn-sm">← Back</Link><PrintButton /></div>
      <article className="mx-auto max-w-3xl space-y-5 rounded-xl bg-white p-6 text-black print:p-0">
        <header className="text-center">
          <h1 className="text-xl font-bold">Progress report</h1>
          <p className="text-sm">{s.full_name} ({s.student_code}) · {fmtDate(todayDhaka() + "T00:00:00+06:00")}</p>
          <p className="text-sm">Batches: {(mem ?? []).map((m) => gname.get(m.group_id)).filter(Boolean).join(", ") || "none"}</p>
        </header>

        <section>
          <h2 className="border-b border-black/30 font-semibold">Attendance</h2>
          <p className="mt-1 text-sm">{attPct === null ? "No attendance recorded." : `${attPct}% (present ${c.present}, late ${c.late}, absent ${c.absent}, excused ${c.excused})`}</p>
        </section>

        <section>
          <h2 className="border-b border-black/30 font-semibold">Exams {avg !== null ? `· average ${avg}%` : ""}</h2>
          {rows.length === 0 ? <p className="mt-1 text-sm">No graded exams yet.</p> : (
            <table className="mt-1 w-full text-sm"><tbody>{rows.map((r, i) => <tr key={i} className="border-b border-black/10"><td className="py-1">{r.title}</td><td className="py-1 text-black/60">{fmtDate(r.date)}</td><td className="py-1 text-right font-semibold">{r.p}%</td></tr>)}</tbody></table>
          )}
        </section>

        <section>
          <h2 className="border-b border-black/30 font-semibold">Homework · {hwSubs.size} submitted</h2>
          {hwSubs.size === 0 ? <p className="mt-1 text-sm">No submissions yet.</p> : (
            <table className="mt-1 w-full text-sm"><tbody>{[...hwSubs.values()].slice(0, 15).map((h, i) => <tr key={i} className="border-b border-black/10"><td className="py-1">{h.homework?.title}{h.is_late ? " (late)" : ""}</td><td className="py-1 text-right">{h.marks != null ? `${Number(h.marks)}${h.homework?.max_marks ? ` / ${Number(h.homework.max_marks)}` : ""}` : h.status === "reviewed" ? "reviewed" : "pending"}</td></tr>)}</tbody></table>
          )}
        </section>

        <section>
          <h2 className="border-b border-black/30 font-semibold">Fees</h2>
          {myDues.length === 0 ? <p className="mt-1 text-sm">No fee set.</p> : (
            <table className="mt-1 w-full text-sm"><tbody>{myDues.map((d) => <tr key={d.group_id} className="border-b border-black/10"><td className="py-1">{gname.get(d.group_id)}</td><td className="py-1 text-black/60">paid {taka(d.paid)} of {taka(d.charged)}</td><td className="py-1 text-right font-semibold">{Number(d.outstanding) > 0 ? `${taka(d.outstanding)} due` : "paid up"}</td></tr>)}</tbody></table>
          )}
        </section>
      </article>
    </div>
  );
}
