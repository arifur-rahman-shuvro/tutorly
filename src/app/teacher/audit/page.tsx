import Link from "next/link";
import { requireTeacher } from "@/lib/auth";
import { Empty, PageHeader } from "@/components/ui";
import { fmtDateTime } from "@/lib/time";

export const metadata = { title: "Audit log" };

const LABEL: Record<string, string> = {
  "student.status_changed": "Student status changed",
  "student.password_reset": "Password reset",
  "student.personal_data_removed": "Personal data removed",
  "student.erased": "Student permanently deleted",
  "batch.archived": "Batch archived",
  "batch.restored": "Batch restored",
  "batch.student_transferred": "Student transferred between batches",
  "attendance.corrected": "Attendance corrected",
  "fee.assigned": "Fee assigned", "fee.changed": "Fee changed", "fee.removed": "Fee removed",
  "payment.recorded": "Payment recorded", "payment.voided": "Payment voided",
};

export default async function AuditPage() {
  const { supabase } = await requireTeacher();
  const { data } = await supabase.from("audit_logs").select("id, action, entity, entity_id, details, created_at").order("created_at", { ascending: false }).limit(200);
  const rows = (data ?? []) as any[];
  const ids = [...new Set(rows.filter((r) => r.entity === "student" && r.entity_id).map((r) => r.entity_id))];
  const { data: people } = ids.length ? await supabase.from("profiles").select("id, full_name, student_code").in("id", ids) : { data: [] };
  const who = new Map((people ?? []).map((p: any) => [p.id, p]));
  return (
    <>
      <div className="mb-2"><Link href="/teacher/settings" className="link text-sm">← Settings</Link></div>
      <PageHeader title="Audit log" subtitle="Sensitive changes you made. This list can't be edited or deleted. Last 200 shown." />
      {rows.length === 0 ? <Empty title="Nothing recorded yet" /> : (
        <ul className="card-flat divide-y divide-line text-sm">
          {rows.map((r) => {
            const p: any = r.entity_id ? who.get(r.entity_id) : null;
            const name = p ? `${p.full_name} (${p.student_code})` : r.details?.student_code ?? r.details?.name ?? "";
            return (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-4 py-2.5">
                <span><b>{LABEL[r.action] ?? r.action}</b>{name ? <span className="text-muted"> · {name}</span> : null}</span>
                <span className="text-xs text-muted">{fmtDateTime(r.created_at)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
