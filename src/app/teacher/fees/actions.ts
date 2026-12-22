"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { flash, friendly } from "@/lib/flash";
import { todayDhaka } from "@/lib/time";

const UUID = z.string().uuid();
const money = z.coerce.number().min(0).max(10000000);
const monthInput = z.string().regex(/^\d{4}-\d{2}$/, "Choose a month.").transform((m) => `${m}-01`);

function fail(path: string, error: { message?: string; code?: string }) {
  const m = error.message ?? "";
  const known: Record<string, string> = {
    bad_amount: "Enter an amount greater than zero.", bad_date: "The payment date cannot be in the future.",
    no_fee_assigned: "Assign a fee to this student for that batch first.", reason_required: "Give a reason for voiding.",
    no_default_fee: "Set a default fee per 12-lecture cycle for the batch first.",
  };
  for (const k of Object.keys(known)) if (m.includes(k)) flash(path, "err", known[k]);
  flash(path, "err", friendly(error));
}

export async function saveFee(formData: FormData) {
  const { supabase } = await requireTeacher();
  const student = UUID.parse(formData.get("student"));
  const path = `/teacher/fees/student/${student}`;
  const p = z.object({ group: UUID, fee: money, discount: money })
    .safeParse({ group: formData.get("group"), fee: formData.get("fee"), discount: formData.get("discount") || 0 });
  if (!p.success) flash(path, "err", p.error.issues[0].message);
  if (p.data.discount > p.data.fee) flash(path, "err", "The discount cannot be more than the fee.");
  const { data: existing, error: lookupError } = await supabase.from("student_fees")
    .select("start_month, end_month").match({ student_id: student, group_id: p.data.group }).maybeSingle();
  if (lookupError) fail(path, lookupError);
  const startMonth = existing?.start_month ?? `${todayDhaka().slice(0, 7)}-01`;
  const { error } = await supabase.from("student_fees").upsert(
    { student_id: student, group_id: p.data.group, monthly_fee: p.data.fee, discount: p.data.discount, start_month: startMonth, end_month: existing?.end_month ?? null },
    { onConflict: "student_id,group_id" });
  if (error) fail(path, error);
  revalidatePath(path); revalidatePath("/teacher/fees");
  flash(path, "ok", "Cycle fee saved.");
}

export async function removeFee(formData: FormData) {
  const { supabase } = await requireTeacher();
  const student = UUID.parse(formData.get("student"));
  const group = UUID.parse(formData.get("group"));
  const path = `/teacher/fees/student/${student}`;
  const [{ count: payments }, { count: charges }, { data: opening }] = await Promise.all([
    supabase.from("payments").select("id", { count: "exact", head: true }).match({ student_id: student, group_id: group }),
    supabase.from("fee_charges").select("id", { count: "exact", head: true }).match({ student_id: student, group_id: group }),
    supabase.from("fee_opening_balances").select("opening_balance").match({ student_id: student, group_id: group }).maybeSingle(),
  ]);
  if ((payments ?? 0) > 0 || (charges ?? 0) > 0 || Number(opening?.opening_balance ?? 0) !== 0) flash(path, "err", "This fee has payment, cycle-charge or opening-balance history. Keep it and update the fee instead.");
  const { error } = await supabase.from("student_fees").delete().match({ student_id: student, group_id: group });
  if (error) fail(path, error);
  revalidatePath(path);
  flash(path, "ok", "Fee removed.");
}

export async function recordPayment(formData: FormData) {
  const { supabase } = await requireTeacher();
  const student = UUID.parse(formData.get("student"));
  const path = `/teacher/fees/student/${student}`;
  const p = z.object({
    group: UUID, amount: z.coerce.number().positive("Enter an amount greater than zero.").max(10000000),
    method: z.enum(["cash", "bkash", "nagad", "bank", "other"]), reference: z.string().trim().max(80), note: z.string().trim().max(200),
    paid_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the payment date."),
  }).safeParse({ group: formData.get("group"), amount: formData.get("amount"), method: formData.get("method"), reference: formData.get("reference") ?? "", note: formData.get("note") ?? "", paid_on: formData.get("paid_on") });
  if (!p.success) flash(path, "err", p.error.issues[0].message);
  const { data, error } = await supabase.rpc("record_payment", {
    p_student: student, p_group: p.data.group, p_amount: p.data.amount, p_method: p.data.method,
    p_reference: p.data.reference || null, p_paid_on: p.data.paid_on, p_note: p.data.note || null,
  });
  if (error) fail(path, error);
  revalidatePath(path); revalidatePath("/teacher/fees"); revalidatePath("/student/fees");
  flash(`${path}?receipt=${data}`, "ok", "Payment recorded.");
}

export async function voidPayment(formData: FormData) {
  const { supabase } = await requireTeacher();
  const student = UUID.parse(formData.get("student"));
  const id = UUID.parse(formData.get("id"));
  const path = `/teacher/fees/student/${student}`;
  const { error } = await supabase.rpc("void_payment", { p_payment: id, p_reason: String(formData.get("reason") ?? "") });
  if (error) fail(path, error);
  revalidatePath(path); revalidatePath("/teacher/fees"); revalidatePath("/student/fees");
  flash(path, "ok", "Payment voided. It stays in the history.");
}

export async function setDefaultFee(formData: FormData) {
  const { supabase } = await requireTeacher();
  const group = UUID.parse(formData.get("group"));
  const path = `/teacher/groups/${group}`;
  const raw = String(formData.get("default_fee") ?? "").trim();
  const fee = raw === "" ? null : money.safeParse(raw);
  if (fee && !fee.success) flash(path, "err", "Enter a valid fee.");
  const { error } = await supabase.from("groups").update({ default_fee: fee ? fee.data : null }).eq("id", group);
  if (error) fail(path, error);
  revalidatePath(path);
  flash(path, "ok", "Default fee per 12-lecture cycle saved.");
}

export async function assignBatchFees(formData: FormData) {
  const { supabase } = await requireTeacher();
  const group = UUID.parse(formData.get("group"));
  const path = `/teacher/groups/${group}`;
  const month = monthInput.safeParse(formData.get("month"));
  if (!month.success) flash(path, "err", "Choose the starting month.");
  const { data, error } = await supabase.rpc("assign_batch_fees", { p_group: group, p_month: month.data });
  if (error) fail(path, error);
  revalidatePath(path); revalidatePath("/teacher/fees");
  flash(path, "ok", `Fallback cycle fee assigned to ${data ?? 0} student${data === 1 ? "" : "s"}. Existing individual fees were left unchanged.`);
}
