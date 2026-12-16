import Link from "next/link";
import { requireTeacher } from "@/lib/auth";
import { Flash, PageHeader } from "@/components/ui";
import { HomeworkForm } from "@/components/homework-form";
import { pickerData } from "@/lib/data";
import type { Search } from "@/lib/utils";

export const metadata = { title: "Assign homework" };

export default async function NewHomework({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase } = await requireTeacher();
  const picker = await pickerData(supabase);
  return (
    <>
      <div className="mb-2"><Link href="/teacher/homework" className="link text-sm">← Homework</Link></div>
      <PageHeader title="Assign homework" />
      <Flash ok={sp.ok} err={sp.err} />
      <HomeworkForm picker={picker} selected={[]} />
    </>
  );
}
