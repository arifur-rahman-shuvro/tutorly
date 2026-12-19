import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { TutorlyLogo } from "@/components/brand/TutorlyLogo";
import { Field, Flash } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { createClient } from "@/lib/supabase/server";
import { setNewPassword } from "@/app/account-actions";
import type { Search } from "@/lib/utils";

export const metadata: Metadata = { title: "Set a new password" };

export default async function ResetPassword({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login/forgot?err=" + encodeURIComponent("That link has expired. Ask for a new one."));
  return (
    <main className="fade-in grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center"><TutorlyLogo variant="horizontal" size={44} /></div>
        <div className="glass-strong rounded-3xl p-5 shadow-pop sm:p-6">
          <h1 className="mb-3 text-xl font-semibold">Set a new password</h1>
          <Flash err={sp.err} />
          <form action={setNewPassword} className="space-y-3">
            <Field label="New password" hint="At least 8 characters."><input name="next" type="password" className="input" autoComplete="new-password" required minLength={8} /></Field>
            <Field label="Repeat new password"><input name="confirm" type="password" className="input" autoComplete="new-password" required minLength={8} /></Field>
            <SubmitButton className="w-full" pendingText="Saving…">Save password</SubmitButton>
          </form>
        </div>
      </div>
    </main>
  );
}
