import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { METHOD_LABEL, receiptNo, toCsv } from "@/lib/utils";

export const dynamic = "force-dynamic";

/** CSV of all payments (including voided ones, marked) paid in the given month. */
export async function GET(req: Request) {
  const month = new URL(req.url).searchParams.get("month") ?? "";
  if (!/^\d{4}-\d{2}$/.test(month)) return new NextResponse("Bad month", { status: 400 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (me?.role !== "teacher") return new NextResponse("Forbidden", { status: 403 });

  const [y, m] = month.split("-").map(Number);
  const to = `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
  const { data: pays } = await supabase.from("payments").select("receipt_no, paid_on, amount, method, reference, note, voided_at, void_reason, student_id, group_id").gte("paid_on", `${month}-01`).lte("paid_on", to).order("paid_on").limit(5000);
  const ids = [...new Set((pays ?? []).map((p) => p.student_id))];
  const [{ data: people }, { data: groups }] = await Promise.all([
    ids.length ? supabase.from("profiles").select("id, full_name, student_code").in("id", ids) : Promise.resolve({ data: [] as any[] }),
    supabase.from("groups").select("id, name"),
  ]);
  const who = new Map((people ?? []).map((p: any) => [p.id, p]));
  const gname = new Map((groups ?? []).map((g) => [g.id, g.name]));
  const rows: unknown[][] = [["Receipt", "Date", "Student ID", "Name", "Batch", "Amount", "Method", "Reference", "Note", "Status", "Void reason"]];
  for (const p of pays ?? []) {
    const s: any = who.get(p.student_id);
    rows.push([receiptNo(p.receipt_no), p.paid_on, s?.student_code ?? "", s?.full_name ?? "", gname.get(p.group_id) ?? "", p.amount, METHOD_LABEL[p.method] ?? p.method, p.reference ?? "", p.note ?? "", p.voided_at ? "Voided" : "Valid", p.void_reason ?? ""]);
  }
  return new NextResponse(toCsv(rows), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="payments-${month}.csv"`, "cache-control": "no-store" } });
}
