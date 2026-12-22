import Link from "next/link";
import { requireStudent } from "@/lib/auth";
import { Empty, PageHeader, Section } from "@/components/ui";
import { fmtDate } from "@/lib/time";
import { METHOD_LABEL, receiptNo, taka } from "@/lib/utils";

export const metadata = { title: "Fees" };

export default async function StudentFees() {
  const { supabase, user } = await requireStudent();
  const [{ data: sums }, { data: pays }, { data: groups }, { data: charges }] = await Promise.all([
    supabase.rpc("my_fee_summary"),
    supabase.from("payments").select("id, receipt_no, group_id, amount, method, reference, paid_on, voided_at").eq("student_id", user.id).order("paid_on", { ascending: false }).limit(100),
    supabase.from("groups").select("id, name"),
    supabase.from("fee_charges").select("id, group_id, amount, created_at, fee_cycle_id").eq("student_id", user.id).order("created_at", { ascending: false }).limit(100),
  ]);
  const cycleIds = [...new Set((charges ?? []).map((charge) => charge.fee_cycle_id))];
  const { data: cycles } = cycleIds.length ? await supabase.from("batch_fee_cycles").select("id, cycle_number").in("id", cycleIds) : { data: [] as any[] };
  const cycleNo = new Map((cycles ?? []).map((cycle) => [cycle.id, cycle.cycle_number]));
  const gname = new Map((groups ?? []).map((g) => [g.id, g.name]));
  const rows = (sums ?? []) as any[];
  if (rows.length === 0 && (pays ?? []).length === 0) return <><PageHeader title="Fees" /><Empty title="No fee records" hint="Your teacher has not set a fee for you yet." /></>;
  return (
    <>
      <PageHeader title="Fees" subtitle="Your tuition fee status. Pay your teacher directly; it will appear here once recorded." />
      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        {rows.map((r) => (
          <div key={r.group_id} className="card">
            <div className="font-serif text-lg font-semibold">{gname.get(r.group_id) ?? "Batch"}</div>
            <div className="mt-1 text-sm text-muted">{taka(r.net_fee)} per completed 12-lecture cycle</div>
            <div className="mt-3 flex items-end justify-between">
              <div className="text-xs text-muted">Paid {taka(r.paid)} of {taka(r.charged)}</div>
              <div className={`text-xl font-semibold ${Number(r.outstanding) > 0 ? "text-bad" : ""}`}>{Number(r.outstanding) > 0 ? `${taka(r.outstanding)} due` : Number(r.outstanding) < 0 ? `${taka(-Number(r.outstanding))} advance` : "All paid"}</div>
            </div>
          </div>
        ))}
      </div>
      <Section title="Generated cycle charges">
        {(charges ?? []).length === 0 ? <Empty title="No new cycle charges yet" hint="Your batch generates a charge after every 12 completed lectures." /> : (
          <ul className="card-flat divide-y divide-line text-sm">
            {(charges ?? []).map((charge) => <li key={charge.id} className="flex items-center justify-between gap-3 px-4 py-3"><span><b>{gname.get(charge.group_id) ?? "Batch"}</b><span className="block text-xs text-muted">Cycle {cycleNo.get(charge.fee_cycle_id) ?? "—"} · {fmtDate(charge.created_at)}</span></span><b>{taka(charge.amount)}</b></li>)}
          </ul>
        )}
      </Section>
      <Section title="Payment history">
        {(pays ?? []).length === 0 ? <Empty title="No payments recorded yet" /> : (
          <ul className="card-flat divide-y divide-line text-sm">
            {(pays ?? []).map((p) => (
              <li key={p.id}><Link href={`/student/fees/receipt/${p.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-sunken">
                <span className="min-w-0 truncate"><b>{fmtDate(p.paid_on + "T00:00:00+06:00")}</b> <span className="text-muted">· {gname.get(p.group_id) ?? "Batch"} · {METHOD_LABEL[p.method] ?? p.method} · {receiptNo(p.receipt_no)}</span></span>
                <span className={`shrink-0 font-semibold ${p.voided_at ? "text-muted line-through" : ""}`}>{taka(p.amount)}{p.voided_at ? <span className="badge ml-2 no-underline">Voided</span> : null}</span>
              </Link></li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
