import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStudent } from "@/lib/auth";
import { PrintButton } from "@/components/client";
import { Receipt } from "@/components/receipt";
import type { PageProps } from "@/lib/utils";

export const metadata = { title: "Receipt" };

export default async function StudentReceipt({ params }: PageProps<{ id: string }>) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, user, profile } = await requireStudent();
  const { data: p } = await supabase.from("payments").select("*").eq("id", id).eq("student_id", user.id).maybeSingle();
  if (!p) notFound();
  const { data: g } = await supabase.from("groups").select("name").eq("id", p.group_id).maybeSingle();
  return (
    <>
      <div className="no-print mb-4 flex gap-2"><Link href="/student/fees" className="btn btn-ghost btn-sm">← Back</Link><PrintButton /></div>
      <Receipt p={p} student={{ full_name: profile.full_name, student_code: profile.student_code ?? null }} batch={g?.name ?? "Batch"} />
    </>
  );
}
