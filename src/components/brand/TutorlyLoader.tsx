import { AnimatedSymbolRects } from "./TutorlyLogo";
import { ANIMATION, SYMBOL_VIEWBOX } from "@/lib/brand/animation-config";
import type { LogoTone } from "./TutorlyLogo";

const toneClass: Record<LogoTone, string> = { auto: "tl-sym", indigo: "tl-sym-indigo", white: "tl-sym-white", black: "tl-sym-black", current: "fill-current" };

/** The animated symbol alone (no layout): use when you need just the mark. */
export function AnimatedSymbol({ size = 48, tone = "auto", paused = false, duration, at, only, className }: { size?: number; tone?: LogoTone; paused?: boolean; duration?: number; /** freeze at a point of the cycle, 0..1 (storyboard) */ at?: number; /** animate only one official group (playground) */ only?: string; className?: string }) {
  return (
    <svg
      width={size} height={Math.round(size * 0.9)} viewBox={SYMBOL_VIEWBOX} aria-hidden focusable="false"
      className={`tl-anim tl-run ${paused || at !== undefined ? "tl-paused" : ""} shrink-0 ${toneClass[tone]} ${className ?? ""}`}
      style={{ ...(duration ? { "--tl-dur": `${duration}s` } : {}), ...(at !== undefined ? { "--tl-delay": `${-at * (duration ?? ANIMATION.duration)}s` } : {}) } as React.CSSProperties}
      shapeRendering="geometricPrecision"
    >
      <AnimatedSymbolRects only={only} />
    </svg>
  );
}

/**
 * Branded indeterminate loader.
 *  size="sm"  inline (next to text / in buttons)
 *  size="md"  centered block (default)
 *  size="lg"  large centered
 *  fullscreen covers the viewport (e.g. app start)
 * Use a real progress bar instead when progress is measurable.
 */
export function TutorlyLoader({ size = "md", label, fullscreen = false, className }: { size?: "sm" | "md" | "lg"; label?: string; fullscreen?: boolean; className?: string }) {
  const px = size === "sm" ? 20 : size === "lg" ? 96 : 56;
  if (size === "sm" && !fullscreen) {
    return (
      <span role="status" className={`inline-flex items-center gap-2 align-middle ${className ?? ""}`}>
        <AnimatedSymbol size={px} />
        {label ? <span className="text-sm text-muted">{label}</span> : <span className="sr-only">Loading…</span>}
      </span>
    );
  }
  const body = (
    <div role="status" aria-live="polite" className={`flex flex-col items-center justify-center gap-4 text-center ${className ?? ""}`}>
      <AnimatedSymbol size={px} />
      {label ? <p className="tl-pulse text-sm font-medium text-muted">{label}</p> : <span className="sr-only">Loading…</span>}
    </div>
  );
  if (fullscreen) return <div className="fixed inset-0 z-[100] grid place-items-center bg-bg">{body}</div>;
  return <div className="grid min-h-[40vh] place-items-center py-10">{body}</div>;
}
