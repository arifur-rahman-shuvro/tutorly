import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeacher } from "@/lib/auth";
import { PrintButton } from "@/components/client";
import { Receipt } from "@/components/receipt";
import type { PageProps } from "@/lib/utils";

export const metadata = { title: "Receipt" };

export default async function TeacherReceipt({ params }: PageProps<{ id: string }>) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireTeacher();
  const { data: p } = await supabase.from("payments").select("*, groups(name)").eq("id", id).maybeSingle();
  if (!p) notFound();
  const { data: s } = await supabase.from("profiles").select("full_name, student_code").eq("id", p.student_id).maybeSingle();
  return (
    <>
      <div className="no-print mb-4 flex gap-2"><Link href={`/teacher/fees/student/${p.student_id}`} className="btn btn-ghost btn-sm">← Back</Link><PrintButton /></div>
      <Receipt p={p} student={s ?? { full_name: "Student", student_code: null }} batch={(p as any).groups?.name ?? ""} />
    </>
  );
}
