import Link from "next/link";
import type { Metadata } from "next";
import { TutorlyLogo } from "@/components/brand/TutorlyLogo";
import { Flash } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { requestPasswordReset, requestTeacherReset } from "./actions";
import type { Search } from "@/lib/utils";

export const metadata: Metadata = { title: "Forgot password" };

export default async function ForgotPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { err, ok } = await searchParams;
  return (
    <main className="fade-in grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center"><TutorlyLogo variant="horizontal" size={44} /></div>
        <div className="glass-strong rounded-3xl p-5 shadow-pop sm:p-6">
          <h1 className="text-xl font-semibold">Forgot your password?</h1>
          <p className="mb-4 mt-1 text-sm text-muted">Enter your Student ID and the phone number your teacher has for you. Your teacher will then set a new password for you.</p>
          <Flash ok={ok} err={err} />
          <form action={requestPasswordReset} className="space-y-4">
            <div>
              <label className="label" htmlFor="id">Student ID</label>
              <input id="id" name="id" className="input" autoCapitalize="characters" spellCheck={false} placeholder="e.g. S26-014" required />
            </div>
            <div>
              <label className="label" htmlFor="phone">Phone number</label>
              <input id="phone" name="phone" className="input" inputMode="tel" autoComplete="tel" placeholder="01712345678" required />
            </div>
            <SubmitButton className="btn-lg w-full" pendingText="Sending…">Ask my teacher to reset</SubmitButton>
          </form>
        </div>
        <details className="glass mt-4 rounded-2xl p-4 text-sm">
          <summary className="cursor-pointer font-medium">I am the teacher</summary>
          <p className="mb-3 mt-2 text-muted">We will email you a link to set a new password.</p>
          <form action={requestTeacherReset} className="space-y-3">
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input id="email" name="email" type="email" className="input" autoComplete="email" required />
            </div>
            <SubmitButton className="w-full" pendingText="Sending…">Email me a reset link</SubmitButton>
          </form>
        </details>
        <p className="mt-4 text-center text-sm"><Link href="/login" className="underline">Back to log in</Link></p>
      </div>
    </main>
  );
}
