export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role="img" aria-label="Tutorly" className="shrink-0">
      <rect width="32" height="32" rx="8" fill="rgb(var(--brand))" />
      <path d="M9 10h14M16 10v13" stroke="rgb(var(--brand-ink))" strokeWidth="3" strokeLinecap="round" />
      <path d="M10 25h12" stroke="rgb(var(--brand-ink))" strokeWidth="1.6" strokeLinecap="round" opacity=".6" />
    </svg>
  );
}
