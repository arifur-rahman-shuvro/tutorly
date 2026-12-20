import { Download } from "lucide-react";
import { requireTeacher } from "@/lib/auth";
import { Field, Flash, PageHeader } from "@/components/ui";
import { SubmitButton, ThemeToggle } from "@/components/client";
import { PasswordForm } from "@/components/password-form";
import type { Search } from "@/lib/utils";
import { saveTeacherSettings } from "@/app/account-actions";
import { PushSettings } from "@/components/push-settings";

export const metadata = { title: "Settings" };

export default async function TeacherSettings({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase, profile, user } = await requireTeacher();
  const { data: pp } = await supabase.from("push_prefs").select("muted_kinds").eq("user_id", profile.id).maybeSingle();
  const { data: s } = await supabase.from("settings").select("*").eq("id", 1).single();
  return (
    <>
      <PageHeader title="Settings" />
      <Flash ok={sp.ok} err={sp.err} />
      <div className="grid gap-4 lg:grid-cols-2">
        <form action={saveTeacherSettings} className="card space-y-3">
          <h2 className="text-lg font-semibold">Profile and defaults</h2>
          <Field label="Your name"><input name="full_name" defaultValue={profile.full_name} className="input" required minLength={2} maxLength={120} /></Field>
          <Field label="Email (used to log in)"><input value={user.email ?? ""} className="input" disabled /></Field>
          <Field label="Tuition name" hint="Shown in the top bar for you and your students."><input name="tuition_name" defaultValue={s?.tuition_name} className="input" required maxLength={80} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Default exam duration (minutes)"><input name="duration" type="number" min={1} max={600} defaultValue={s?.default_duration_minutes} className="input" required /></Field>
            <Field label="Default negative marking" hint="Fraction of a question's marks lost per wrong answer. 0 = off, 0.25 = a quarter."><input name="negative" type="number" step="0.05" min={0} max={1} defaultValue={s?.default_negative_marks} className="input" required /></Field>
          </div>
          <Field label="Default result visibility">
            <select name="visibility" defaultValue={s?.default_result_visibility} className="input">
              <option value="full">Score and answer review</option>
              <option value="score">Score only</option>
              <option value="hidden">Hidden</option>
            </select>
          </Field>
          <SubmitButton>Save settings</SubmitButton>
        </form>

        <div className="space-y-4">
          <PushSettings muted={pp?.muted_kinds ?? []} kinds={[
            { kind: "problem", label: "Student questions", hint: "When a student asks something" },
            { kind: "homework", label: "Homework submitted", hint: "When a student hands in work" },
          ]} />
          <PasswordForm base="/teacher" />
          <div className="card space-y-3">
            <h2 className="text-lg font-semibold">Theme</h2>
            <div className="flex items-center gap-3"><ThemeToggle /><span className="text-sm text-muted">Switch between light and dark.</span></div>
          </div>
          <div className="card space-y-3">
            <h2 className="text-lg font-semibold">Back up your data</h2>
            <p className="text-sm text-muted">Downloads every student, group, exam, result, homework and notice as one JSON file. Notes themselves stay in your Google Drive. Do this regularly, and always before deleting anything.</p>
            <a href="/teacher/export" className="btn" download><Download size={16} /> Download backup (JSON)</a>
          </div>
          <div className="card space-y-3">
            <h2 className="text-lg font-semibold">Audit log</h2>
            <p className="text-sm text-muted">A permanent record of password resets, deactivations, batch changes and deletions.</p>
            <a href="/teacher/audit" className="btn">View audit log</a>
          </div>
        </div>
      </div>
    </>
  );
}
