import { requireStudent } from "@/lib/auth";
import { Flash, PageHeader } from "@/components/ui";
import { ThemeToggle } from "@/components/client";
import { PasswordForm } from "@/components/password-form";
import { Field } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { saveRecoveryEmail } from "@/app/account-actions";
import { PushSettings } from "@/components/push-settings";
import type { Search } from "@/lib/utils";

export const metadata = { title: "Settings" };

export default async function StudentSettings({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase, profile } = await requireStudent();
  const { data: me } = await supabase.from("profiles").select("recovery_email").eq("id", profile.id).maybeSingle();
  const { data: pp } = await supabase.from("push_prefs").select("muted_kinds").eq("user_id", profile.id).maybeSingle();
  const { data: groups } = await supabase.from("groups").select("id, name").order("name");
  return (
    <>
      <PageHeader title="Settings" />
      <Flash ok={sp.ok} err={sp.err} />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <h2 className="mb-3 text-lg font-semibold">My profile</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-muted">Name</dt><dd className="font-medium">{profile.full_name}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Student ID</dt><dd className="font-mono font-medium">{profile.student_code}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Groups</dt><dd className="text-right font-medium">{(groups ?? []).map((g) => g.name).join(", ") || "—"}</dd></div>
          </dl>
          <p className="hint mt-3">To change your name or phone number, ask your teacher.</p>
          <div className="mt-4 flex items-center gap-3 border-t border-line pt-4"><ThemeToggle /><span className="text-sm text-muted">Light or dark theme</span></div>
        </div>
        <PushSettings muted={pp?.muted_kinds ?? []} kinds={[
          { kind: "exam", label: "Exams and quizzes", hint: "When a new one is published" },
          { kind: "homework", label: "Homework", hint: "New homework" },
          { kind: "notice", label: "Notices", hint: "Messages from your teacher" },
          { kind: "resource", label: "New notes", hint: "Study material" },
          { kind: "reply", label: "Answers to your questions", hint: "When your teacher replies" },
          { kind: "feedback", label: "Homework feedback", hint: "When your work is reviewed" },
        ]} />
        <PasswordForm base="/student" />
        <form action={saveRecoveryEmail} className="card space-y-3">
          <h2 className="text-lg font-semibold">Recovery email</h2>
          <p className="hint">Optional. If you forget your password, we send a 6-digit code to this email so you can choose a new one yourself.</p>
          <Field label="Email"><input name="email" type="email" defaultValue={me?.recovery_email ?? ""} className="input" autoComplete="email" maxLength={200} /></Field>
          <SubmitButton>Save email</SubmitButton>
        </form>
      </div>
    </>
  );
}
