import { PasswordField } from "@/components/password-field";
import Link from "next/link";
import type { Metadata } from "next";
import { TutorlyLogo } from "@/components/brand/TutorlyLogo";
import { Flash } from "@/components/ui";
import { SubmitButton, ThemeToggle } from "@/components/client";
import { login } from "./actions";
import type { Search } from "@/lib/utils";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { err, ok } = await searchParams;
  return (
    <main className="fade-in grid min-h-screen place-items-center px-4 py-10">
      <div className="absolute right-3 top-3"><ThemeToggle /></div>
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mb-3 flex justify-center"><TutorlyLogo variant="horizontal" size={52} /></div>
          <h1 className="sr-only">Tutorly</h1>
          <p className="mt-1 text-sm text-muted">Your teaching, simplified.</p>
        </div>
        <div className="glass-strong rounded-3xl p-5 shadow-pop sm:p-6">
          <Flash ok={ok} err={err} />
          <form action={login} className="space-y-4">
            <div>
              <label className="label" htmlFor="id">Student ID</label>
              <input id="id" name="id" className="input" autoComplete="username" autoCapitalize="characters" spellCheck={false} placeholder="e.g. S26-014" required />
              <p className="hint">Teachers: use your email address here.</p>
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <PasswordField />
            </div>
            <SubmitButton className="btn-lg w-full" pendingText="Signing in…">Log in</SubmitButton>
          </form>
        </div>
        <p className="mt-4 text-center text-sm text-muted"><Link href="/login/forgot" className="underline">Forgot your password?</Link></p>
      </div>
    </main>
  );
}
