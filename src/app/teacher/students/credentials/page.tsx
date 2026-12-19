import Link from "next/link";
import { requireTeacher } from "@/lib/auth";
import { readCredentials } from "@/lib/credentials";
import { Empty, Flash, PageHeader } from "@/components/ui";
import { CopyButton, PrintButton } from "@/components/client";
import { waLink } from "@/lib/whatsapp";
import { MessageCircle } from "lucide-react";
import type { Search } from "@/lib/utils";

export const metadata = { title: "Login details" };

export default async function Credentials({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase } = await requireTeacher();
  const list = await readCredentials();
  const { data: settings } = await supabase.from("settings").select("tuition_name").maybeSingle();
  const { data: ph } = list.length ? await supabase.from("profiles").select("student_code, phone, guardian_phone").in("student_code", list.map((c) => c.code)) : { data: [] };
  const phones = new Map((ph ?? []).map((p) => [p.student_code, p.phone as string | null]));
  const text = list.map((c) => `${c.name}\nStudent ID: ${c.code}\nPassword: ${c.password}`).join("\n\n");

  return (
    <>
      <PageHeader title="Login details" subtitle="Shown once. Passwords are not stored anywhere readable, so print or copy this now."
        actions={list.length ? <><CopyButton text={text} label="Copy all" /><PrintButton /></> : undefined} />
      <Flash err={sp.err} />
      {list.length === 0 ? (
        <Empty title="Nothing to show" hint="These details are only available for a few minutes after creating or resetting a password. You can always reset a password from the student's page."
          action={<Link href="/teacher/students" className="btn">Back to students</Link>} />
      ) : (
        <>
          <p className="mb-3 hidden text-sm print:block">{settings?.tuition_name} · Log in with your Student ID and password.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((c) => (
              <div key={c.code} className="card break-inside-avoid">
                <div className="font-semibold">{c.name}</div>
                <dl className="mt-2 space-y-1 text-sm">
                  <div className="flex justify-between gap-2"><dt className="text-muted">Student ID</dt><dd className="font-mono font-semibold">{c.code}</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-muted">Password</dt><dd className="font-mono font-semibold">{c.password}</dd></div>
                </dl>
                <a className="btn btn-sm no-print mt-3 w-full" target="_blank" rel="noopener noreferrer"
                  href={waLink(`${settings?.tuition_name ?? "Tutorly"}\nStudent ID: ${c.code}\nPassword: ${c.password}\nLog in and change your password in Settings.`, phones.get(c.code))}>
                  <MessageCircle size={14} aria-hidden /> Send on WhatsApp
                </a>
              </div>
            ))}
          </div>
          <div className="no-print mt-5"><Link href="/teacher/students" className="btn">Done</Link></div>
        </>
      )}
    </>
  );
}
