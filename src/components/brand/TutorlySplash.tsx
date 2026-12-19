import { TutorlyLogo } from "./TutorlyLogo";

/**
 * App-launch screen: the ORIGINAL STATIC logo only (indigo on light, white on dark).
 * Deliberately no animation: the morphing loader is for in-app loading states only.
 */
export function TutorlySplash({ tagline = "Your teaching, simplified." }: { tagline?: string }) {
  return (
    <div role="status" aria-live="polite" className="fixed inset-0 z-[100] grid place-items-center bg-bg px-6">
      <div className="flex flex-col items-center gap-6 text-center">
        <TutorlyLogo variant="mark" size={104} />
        <div>
          <div className="text-2xl font-bold tracking-[0.18em] text-ink">TUTORLY</div>
          <p className="mt-1 text-sm text-muted">{tagline}</p>
        </div>
        <span className="sr-only">Loading…</span>
      </div>
    </div>
  );
}
