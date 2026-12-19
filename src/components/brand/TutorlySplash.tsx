import { AnimatedSymbol } from "./TutorlyLoader";

/** Full-screen first-load experience: animated symbol + wordmark + tagline. */
export function TutorlySplash({ tagline = "Your teaching, simplified." }: { tagline?: string }) {
  return (
    <div role="status" aria-live="polite" className="fixed inset-0 z-[100] grid place-items-center bg-bg px-6">
      <div className="flex flex-col items-center gap-6 text-center">
        <AnimatedSymbol size={104} />
        <div>
          <div className="text-2xl font-bold tracking-[0.18em] text-ink">TUTORLY</div>
          <p className="tl-pulse mt-1 text-sm text-muted">{tagline}</p>
        </div>
        <span className="sr-only">Loading…</span>
      </div>
    </div>
  );
}
