import { Field } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { changePassword } from "@/app/account-actions";

export function PasswordForm({ base }: { base: "/teacher" | "/student" }) {
  return (
    <form action={changePassword} className="card space-y-3">
      <h2 className="text-lg font-semibold">Change password</h2>
      <input type="hidden" name="base" value={base} />
      <Field label="Current password"><input name="current" type="password" className="input" autoComplete="current-password" required /></Field>
      <Field label="New password" hint="At least 8 characters."><input name="next" type="password" className="input" autoComplete="new-password" required minLength={8} /></Field>
      <Field label="Repeat new password"><input name="confirm" type="password" className="input" autoComplete="new-password" required minLength={8} /></Field>
      <SubmitButton>Change password</SubmitButton>
    </form>
  );
}
