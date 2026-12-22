import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeacher } from "@/lib/auth";
import { Empty, Field, Flash, PageHeader, Section } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/client";
import { fmtDate, todayDhaka } from "@/lib/time";
import { METHOD_LABEL, receiptNo, taka, type PageProps } from "@/lib/utils";
import { recordPayment, removeFee, saveFee, voidPayment } from "../../actions";

export const metadata = { title: "Student fees" };

export default async function StudentFeePage({ params, searchParams }: PageProps<{ id: string }>) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireTeacher();
  const { data: s } = await supabase.from("profiles").select("full_name, student_code, status").eq("id", id).eq("role", "student").maybeSingle();
  if (!s) notFound();
  const [{ data: fees }, { data: dues }, { data: pays }, { data: mem }, { data: groups }, { data: charges }] = await Promise.all([
    supabase.from("student_fees").select("*").eq("student_id", id),
    supabase.rpc("fee_dues", { p_group: null }),
    supabase.from("payments").select("*").eq("student_id", id).order("paid_on", { ascending: false }).order("created_at", { ascending: false }).limit(200),
    supabase.from("group_members").select("group_id").eq("student_id", id).is("left_at", null),
    supabase.from("groups").select("id, name, default_fee").order("name"),
    supabase.from("fee_charges").select("id, group_id, amount, created_at, fee_cycle_id").eq("student_id", id).order("created_at", { ascending: false }).limit(100),
  ]);
  const cycleIds = [...new Set((charges ?? []).map((charge) => charge.fee_cycle_id))];
  const { data: cycles } = cycleIds.length ? await supabase.from("batch_fee_cycles").select("id, cycle_number").in("id", cycleIds) : { data: [] as any[] };
  const cycleNo = new Map((cycles ?? []).map((cycle) => [cycle.id, cycle.cycle_number]));
  const gname = new Map((groups ?? []).map((g) => [g.id, g.name]));
  const mine = ((dues ?? []) as any[]).filter((d) => d.student_id === id);
  const feeFor = new Map((fees ?? []).map((f) => [f.group_id, f]));
  const memberOf = new Set((mem ?? []).map((m) => m.group_id));
  const unassigned = (groups ?? []).filter((g) => !feeFor.has(g.id) && memberOf.has(g.id));
  const today = todayDhaka();
  const thisMonth = today.slice(0, 7);

  const FeeForm = ({ group, f, label }: { group: string; f?: any; label: string }) => (
    <form action={saveFee} className="grid grid-cols-2 gap-2 sm:grid-cols-5 sm:items-end">
      <input type="hidden" name="student" value={id} /><input type="hidden" name="group" value={group} />
      <Field label="Fee per 12-lecture cycle"><input name="fee" type="number" min={0} step="0.01" className="input" required defaultValue={f?.monthly_fee ?? (groups ?? []).find((g) => g.id === group)?.default_fee ?? ""} /></Field>
      <Field label="Discount"><input name="discount" type="number" min={0} step="0.01" className="input" defaultValue={f?.discount ?? 0} /></Field>
      <Field label="Fee record start month"><input name="start" type="month" className="input" required defaultValue={f?.start_month?.slice(0, 7) ?? thisMonth} /></Field>
      <Field label="Fee record end month"><input name="end" type="month" className="input" defaultValue={f?.end_month?.slice(0, 7) ?? ""} /></Field>
      <SubmitButton>{label}</SubmitButton>
    </form>
  );

  return (
    <>
      <div className="mb-2"><Link href="/teacher/fees" className="link text-sm">← Fees</Link></div>
      <PageHeader title={s.full_name} subtitle={`${s.student_code ?? ""} · fees and payments`} actions={<Link href={`/teacher/students/${id}`} className="btn">Student profile</Link>} />
      <Flash ok={sp.ok} err={sp.err} />
      {typeof sp.receipt === "string" && /^[0-9a-f-]{36}$/i.test(sp.receipt) && <div className="mb-4"><Link href={`/teacher/fees/receipt/${sp.receipt}`} className="btn btn-primary">Open receipt</Link></div>}

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <Section title="Fee per batch">
            <div className="space-y-3">
              {(fees ?? []).map((f) => {
                const d = mine.find((x) => x.group_id === f.group_id);
                return (
                  <div key={f.id} className="card space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold">{gname.get(f.group_id)}</div>
                      {d ? <div className={`text-sm font-semibold ${Number(d.outstanding) > 0 ? "text-bad" : ""}`}>{Number(d.outstanding) > 0 ? `${taka(d.outstanding)} due` : Number(d.outstanding) < 0 ? `${taka(-Number(d.outstanding))} advance` : "All paid"} <span className="font-normal text-muted">· charged {taka(d.charged)}, paid {taka(d.paid)}</span></div> : null}
                    </div>
                    <FeeForm group={f.group_id} f={f} label="Update" />
                    <form action={removeFee}><input type="hidden" name="student" value={id} /><input type="hidden" name="group" value={f.group_id} /><ConfirmButton message="Remove this fee? Only possible if there are no payments." className="btn-ghost">Remove fee</ConfirmButton></form>
                  </div>
                );
              })}
              {unassigned.map((g) => (
                <div key={g.id} className="card space-y-2"><div className="font-semibold">{g.name} <span className="text-sm font-normal text-muted">· no fee yet</span></div><FeeForm group={g.id} label="Set fee" /></div>
              ))}
              {(fees ?? []).length === 0 && unassigned.length === 0 && <Empty title="Not in any batch" hint="Add the student to a batch first." />}
            </div>
          </Section>

          <Section title="Generated cycle charges">\n            {(charges ?? []).length === 0 ? <Empty title="No cycle charges yet" hint="A charge is generated when the batch completes 12 lectures." /> : (\n              <ul className="card-flat divide-y divide-line text-sm">\n                {(charges ?? []).map((charge) => <li key={charge.id} className="flex items-center justify-between gap-3 px-4 py-3"><span><b>{gname.get(charge.group_id)}</b><span className="block text-xs text-muted">Cycle {cycleNo.get(charge.fee_cycle_id) ?? "—"} · {fmtDate(charge.created_at)}</span></span><b>{taka(charge.amount)}</b></li>)}\n              </ul>\n            )}\n          </Section>\n\n          <Section title="Payment history">
            {(pays ?? []).length === 0 ? <Empty title="No payments yet" /> : (
              <ul className="card-flat divide-y divide-line text-sm">
                {(pays ?? []).map((p) => (
                  <li key={p.id} className="space-y-2 px-4 py-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate"><b>{fmtDate(p.paid_on + "T00:00:00+06:00")}</b> <span className="text-muted">· {gname.get(p.group_id)} · {METHOD_LABEL[p.method] ?? p.method}{p.reference ? ` · ${p.reference}` : ""} · {receiptNo(p.receipt_no)}</span></span>
                      <span className={`shrink-0 font-semibold ${p.voided_at ? "text-muted line-through" : ""}`}>{taka(p.amount)}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/teacher/fees/receipt/${p.id}`} className="btn btn-sm">Receipt</Link>
                      {p.voided_at ? <span className="badge">Voided: {p.void_reason}</span> : (
                        <form action={voidPayment} className="flex flex-wrap items-center gap-2">
                          <input type="hidden" name="student" value={id} /><input type="hidden" name="id" value={p.id} />
                          <input name="reason" className="input h-9 w-40 text-xs" placeholder="Reason to void" maxLength={200} required aria-label="Reason to void" />
                          <ConfirmButton message="Void this payment? It stays in the history but no longer counts." className="btn-ghost">Void</ConfirmButton>
                        </form>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>

        <form action={recordPayment} className="card space-y-3 self-start">
          <h2 className="text-lg font-semibold">Record a payment</h2>
          <input type="hidden" name="student" value={id} />
          {(fees ?? []).length === 0 ? <p className="text-sm text-muted">Set a fee for a batch first.</p> : (
            <>
              <Field label="Batch"><select name="group" className="input">{(fees ?? []).map((f) => <option key={f.group_id} value={f.group_id}>{gname.get(f.group_id)}</option>)}</select></Field>
              <Field label="Amount (৳)"><input name="amount" type="number" min={1} step="0.01" className="input" required inputMode="decimal" /></Field>
              <Field label="Method"><select name="method" className="input"><option value="cash">Cash</option><option value="bkash">bKash</option><option value="nagad">Nagad</option><option value="bank">Bank</option><option value="other">Other</option></select></Field>
              <Field label="Transaction ID (optional)"><input name="reference" className="input" maxLength={80} /></Field>
              <Field label="Date"><input name="paid_on" type="date" className="input" required defaultValue={today} max={today} /></Field>
              <Field label="Note (optional)"><input name="note" className="input" maxLength={200} placeholder="e.g. Cycle 1" /></Field>
              <SubmitButton>Save payment</SubmitButton>
            </>
          )}
        </form>
      </div>
    </>
  );
}
