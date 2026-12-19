import { BRAND, PIECES, SYMBOL_VIEWBOX } from "@/lib/brand/animation-config";

export type LogoTone = "auto" | "indigo" | "white" | "black" | "current";
const toneClass: Record<LogoTone, string> = { auto: "tl-sym", indigo: "tl-sym-indigo", white: "tl-sym-white", black: "tl-sym-black", current: "fill-current" };

/** The five official groups, exact master geometry (static). */
function SymbolPaths() {
  return (
    <>
      <path id="outer-left" d="M 0,0 H 288 V 76 H 76 V 212 H 0 Z" />
      <path id="outer-right" d="M 312,0 H 600 V 212 H 524 V 76 H 312 Z" />
      <path id="inner-left" d="M 100,100 H 288 V 440 H 212 V 176 H 100 Z" />
      <path id="inner-right" d="M 312,100 H 500 V 176 H 388 V 440 H 312 Z" />
      <path id="base-bar" d="M 171,464 H 429 V 540 H 171 Z" />
    </>
  );
}

/** Animation-ready symbol (9 rects; union at rest == official symbol). */
export function AnimatedSymbolRects({ only }: { only?: string }) {
  return (
    <>
      {PIECES.map((p) => <rect key={p.cls} className={`tl-p ${p.cls}`} x={p.x} y={p.y} width={p.w} height={p.h} style={only && only !== p.group ? { animation: "none" } : undefined} />)}
    </>
  );
}

/**
 * Brand logo.
 *  - mark: standalone symbol (indigo on light, white on dark, or a fixed tone)
 *  - tile: app-icon tile (indigo tile, white symbol), best for small spots
 *  - horizontal: symbol + TUTORLY wordmark (theme aware)
 */
export function TutorlyLogo({
  variant = "mark", size = 32, tone = "auto", className, title = "Tutorly",
}: { variant?: "mark" | "tile" | "horizontal"; size?: number; tone?: LogoTone; className?: string; title?: string }) {
  if (variant === "tile") {
    return (
      <svg width={size} height={size} viewBox="0 0 720 720" role="img" aria-label={title} className={`shrink-0 ${className ?? ""}`}>
        <rect width="720" height="720" rx="112" fill={BRAND.indigo} />
        <g transform="translate(92 96) scale(0.893333)" fill="#FFFFFF"><SymbolPaths /></g>
      </svg>
    );
  }
  if (variant === "horizontal") {
    return (
      <svg height={size} viewBox="0 0 1120 270" role="img" aria-label={title} className={`w-auto shrink-0 ${className ?? ""}`} style={{ aspectRatio: "1120 / 270" }}>
        <g transform="scale(0.48)" className="tl-sym-indigo"><SymbolPaths /></g>
        <text x="330" y="190" className="tl-wordmark" fontFamily="Inter, Manrope, Avenir Next, Arial, sans-serif" fontSize="116" fontWeight="700" letterSpacing="3">TUTORLY</text>
      </svg>
    );
  }
  return (
    <svg width={size} height={size * 0.9} viewBox={SYMBOL_VIEWBOX} role="img" aria-label={title} className={`shrink-0 ${toneClass[tone]} ${className ?? ""}`}>
      <SymbolPaths />
    </svg>
  );
}
