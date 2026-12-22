import Link from "next/link";
import { requireTeacher } from "@/lib/auth";
import { Empty, Field, Flash, PageHeader, Section } from "@/components/ui";
import { todayDhaka } from "@/lib/time";
import { METHOD_LABEL, taka, type Search } from "@/lib/utils";

export const metadata = { title: "Fees" };

export default async function FeesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase } = await requireTeacher();
  const today = todayDhaka();
  const month = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : today.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const from = `${month}-01`;
  const to = `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
  const onlyDue = sp.due !== "0";

  const [{ data: dues, error: duesErr }, { data: groups }, { data: people }, { data: pays }] = await Promise.all([
    supabase.rpc("fee_dues", { p_group: typeof sp.group === "string" && /^[0-9a-f-]{36}$/i.test(sp.group) ? sp.group : null }),
    supabase.from("groups").select("id, name").order("name"),
    supabase.from("profiles").select("id, full_name, student_code, status").eq("role", "student"),
    supabase.from("payments").select("id, receipt_no, student_id, group_id, amount, method, paid_on, voided_at").gte("paid_on", from).lte("paid_on", to).order("paid_on", { ascending: false }).limit(1000),
  ]);
  const who = new Map((people ?? []).map((p) => [p.id, p]));
  const gname = new Map((groups ?? []).map((g) => [g.id, g.name]));
  const rows = ((dues ?? []) as any[]).filter((r) => who.get(r.student_id)?.status === "active").sort((a, b) => Number(b.outstanding) - Number(a.outstanding));
  const shown = onlyDue ? rows.filter((r) => Number(r.outstanding) > 0) : rows;
  const totalOut = rows.reduce((s, r) => s + Math.max(0, Number(r.outstanding)), 0);

  const valid = ((pays ?? []) as any[]).filter((p) => !p.voided_at);
  const collected = valid.reduce((s, p) => s + Number(p.amount), 0);
  const byMethod: Record<string, number> = {};
  const byBatch: Record<string, number> = {};
  for (const p of valid) { byMethod[p.method] = (byMethod[p.method] ?? 0) + Number(p.amount); byBatch[p.group_id] = (byBatch[p.group_id] ?? 0) + Number(p.amount); }

  return (
    <>
      <PageHeader title="Fees" subtitle="Record payments and see who owes what. No online payments, this is your own ledger."
        actions={<a href={`/teacher/fees/export?month=${month}`} className="btn" download>Download CSV</a>} />
      <Flash ok={sp.ok} err={sp.err || (duesErr ? "Could not load dues." : undefined)} />

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <div className="card"><div className="text-xs text-muted">Collected in {month}</div><div className="text-2xl font-semibold">{taka(collected)}</div></div>
        <div className="card"><div className="text-xs text-muted">Total outstanding (all fee cycles)</div><div className="text-2xl font-semibold">{taka(totalOut)}</div></div>
        <div className="card"><div className="text-xs text-muted">Students with dues</div><div className="text-2xl font-semibold">{rows.filter((r) => Number(r.outstanding) > 0).length}</div></div>
      </div>

      <form method="get" className="mb-3 flex flex-wrap items-end gap-2">
        <Field label="Batch"><select name="group" defaultValue={typeof sp.group === "string" ? sp.group : ""} className="input"><option value="">All batches</option>{(groups ?? []).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
        <Field label="Report month"><input type="month" name="month" defaultValue={month} className="input" /></Field>
        <Field label="Show"><select name="due" defaultValue={onlyDue ? "1" : "0"} className="input"><option value="1">Only with dues</option><option value="0">Everyone</option></select></Field>
        <button className="btn">Apply</button>
      </form>

      <Section title="Dues by student">
        {shown.length === 0 ? <Empty title={rows.length === 0 ? "No fees assigned yet" : "No dues"} hint={rows.length === 0 ? "Open a batch and set its fallback fee per 12-lecture cycle. Individual fees can be set on each student page. Or open a student's fee page." : undefined} /> : (
          <div className="card-flat overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-sunken text-left text-xs text-muted"><tr><th className="px-4 py-2">Student</th><th className="px-2 py-2">Batch</th><th className="px-2 py-2 text-right">Per cycle</th><th className="px-2 py-2 text-right">Charged</th><th className="px-2 py-2 text-right">Paid</th><th className="px-4 py-2 text-right">Due</th></tr></thead>
              <tbody className="divide-y divide-line">
                {shown.map((r) => (
                  <tr key={`${r.student_id}-${r.group_id}`}>
                    <td className="px-4 py-2"><Link href={`/teacher/fees/student/${r.student_id}`} className="font-medium hover:underline">{who.get(r.student_id)?.full_name}</Link><div className="text-xs text-muted">{who.get(r.student_id)?.student_code}</div></td>
                    <td className="px-2 py-2">{gname.get(r.group_id)}</td>
                    <td className="px-2 py-2 text-right">{taka(r.net_fee)}</td><td className="px-2 py-2 text-right">{taka(r.charged)}</td><td className="px-2 py-2 text-right">{taka(r.paid)}</td>
                    <td className={`px-4 py-2 text-right font-semibold ${Number(r.outstanding) > 0 ? "text-bad" : ""}`}>{Number(r.outstanding) < 0 ? `${taka(-Number(r.outstanding))} advance` : taka(r.outstanding)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title={`Collection report · ${month}`}>
        {valid.length === 0 ? <Empty title="No payments this month" /> : (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="card-flat divide-y divide-line text-sm">
              <div className="bg-sunken px-4 py-2 text-xs font-semibold text-muted">By method</div>
              {Object.entries(byMethod).map(([k, v]) => <div key={k} className="flex justify-between px-4 py-2"><span>{METHOD_LABEL[k] ?? k}</span><b>{taka(v)}</b></div>)}
            </div>
            <div className="card-flat divide-y divide-line text-sm">
              <div className="bg-sunken px-4 py-2 text-xs font-semibold text-muted">By batch</div>
              {Object.entries(byBatch).map(([k, v]) => <div key={k} className="flex justify-between px-4 py-2"><span>{gname.get(k) ?? "Batch"}</span><b>{taka(v)}</b></div>)}
            </div>
          </div>
        )}
      </Section>
    </>
  );
}
