import Link from "next/link";
import type { Metadata } from "next";
import { TutorlyLogo } from "@/components/brand/TutorlyLogo";
import { Field, Flash } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { resetWithCode } from "../actions";
import type { Search } from "@/lib/utils";

export const metadata: Metadata = { title: "Enter your code" };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { id, ok, err } = await searchParams;
  return (
    <main className="fade-in grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center"><TutorlyLogo variant="horizontal" size={44} /></div>
        <div className="glass-strong rounded-3xl p-5 shadow-pop sm:p-6">
          <h1 className="mb-3 text-xl font-semibold">Enter the code from your email</h1>
          <Flash ok={ok} err={err} />
          <form action={resetWithCode} className="space-y-3">
            <Field label="Student ID"><input name="id" className="input" defaultValue={id ?? ""} autoCapitalize="characters" spellCheck={false} required /></Field>
            <Field label="6-digit code"><input name="otp" className="input text-center text-xl tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></Field>
            <Field label="New password" hint="At least 8 characters."><input name="next" type="password" className="input" autoComplete="new-password" required minLength={8} /></Field>
            <Field label="Repeat new password"><input name="confirm" type="password" className="input" autoComplete="new-password" required minLength={8} /></Field>
            <SubmitButton className="w-full" pendingText="Saving…">Set new password</SubmitButton>
          </form>
        </div>
        <p className="mt-4 text-center text-sm"><Link href="/login/forgot" className="underline">Send a new code</Link> · <Link href="/login" className="underline">Back to log in</Link></p>
      </div>
    </main>
  );
}
