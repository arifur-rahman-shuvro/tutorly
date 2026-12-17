import { fmtDate } from "@/lib/time";
import { METHOD_LABEL, receiptNo, taka } from "@/lib/utils";

export function Receipt({ p, student, batch }: { p: any; student: { full_name: string; student_code: string | null }; batch: string }) {
  return (
    <article className="mx-auto max-w-md rounded-xl border border-line bg-white p-6 text-black print:border-0">
      <div className="text-center">
        <div className="font-serif text-xl font-bold">Tutorly</div>
        <div className="text-sm">Tuition fee receipt</div>
      </div>
      <hr className="my-3 border-black/30" />
      <dl className="space-y-1.5 text-sm">
        <div className="flex justify-between"><dt>Receipt no.</dt><dd className="font-semibold">{receiptNo(p.receipt_no)}</dd></div>
        <div className="flex justify-between"><dt>Date</dt><dd>{fmtDate(p.paid_on + "T00:00:00+06:00")}</dd></div>
        <div className="flex justify-between"><dt>Student</dt><dd className="text-right">{student.full_name}{student.student_code ? ` (${student.student_code})` : ""}</dd></div>
        <div className="flex justify-between"><dt>Batch</dt><dd>{batch}</dd></div>
        <div className="flex justify-between"><dt>Method</dt><dd>{METHOD_LABEL[p.method] ?? p.method}{p.reference ? ` · ${p.reference}` : ""}</dd></div>
        {p.note ? <div className="flex justify-between"><dt>Note</dt><dd className="text-right">{p.note}</dd></div> : null}
      </dl>
      <div className="my-4 rounded-lg border border-black/30 py-3 text-center">
        <div className="text-xs">Amount received</div>
        <div className="text-2xl font-bold">{taka(p.amount)}</div>
      </div>
      {p.voided_at ? <p className="text-center text-sm font-bold text-red-700">VOIDED{p.void_reason ? `: ${p.void_reason}` : ""}</p> : null}
      <p className="mt-6 text-right text-xs">Teacher's signature: ______________</p>
    </article>
  );
}
