/**
 * TUTORLY logo geometry + animation config (single source of truth for the loader).
 * The five official groups are split into 9 rectangles whose UNION at rest is
 * exactly the official master paths (public/brand/symbols/symbol-indigo.svg).
 * Every rectangle animates at the same time (one shared cycle) along its own axis.
 */
export const BRAND = { indigo: "#4338E8", navy: "#101C2C", white: "#FFFFFF", black: "#000000" } as const;
export const SYMBOL_VIEWBOX = "0 0 600 540";

export type Piece = {
  group: "outer-left" | "outer-right" | "inner-left" | "inner-right" | "base-bar";
  cls: string; // css class (keyframes live in globals.css / logo-animated.svg)
  x: number; y: number; w: number; h: number;
  /** what the piece does mid-cycle (documentation + playground storyboard) */
  motion: string;
};

export const PIECES: Piece[] = [
  { group: "outer-left", cls: "tl-ol-bar", x: 0, y: 0, w: 290, h: 72, motion: "top bar retracts toward the upper-left corner" },
  { group: "outer-left", cls: "tl-ol-leg", x: 0, y: 0, w: 72, h: 212, motion: "left leg extends down to the lower region" },
  { group: "outer-right", cls: "tl-or-bar", x: 310, y: 0, w: 290, h: 72, motion: "top bar retracts toward the upper-right corner" },
  { group: "outer-right", cls: "tl-or-leg", x: 528, y: 0, w: 72, h: 212, motion: "right leg extends down to the lower-right region" },
  { group: "inner-left", cls: "tl-il-bar", x: 100, y: 94, w: 190, h: 72, motion: "bar stretches right across the centre" },
  { group: "inner-left", cls: "tl-il-col", x: 100, y: 94, w: 122, h: 350, motion: "column slides to the centre and shortens" },
  { group: "inner-right", cls: "tl-ir-bar", x: 310, y: 94, w: 190, h: 72, motion: "bar stretches left across the centre" },
  { group: "inner-right", cls: "tl-ir-col", x: 378, y: 94, w: 122, h: 350, motion: "column slides to the centre and shortens" },
  { group: "base-bar", cls: "tl-base", x: 175, y: 466, w: 250, h: 74, motion: "bar stretches to the full bottom width" },
];

export const ANIMATION = {
  /** one full cycle, seconds (all pieces share it) */
  duration: 2.8,
  easing: "cubic-bezier(.65,0,.35,1)",
  /** rest -> hold -> transformed -> hold -> rest */
  keyframes: { restEnd: 8, openStart: 46, openEnd: 58, closeEnd: 96 },
} as const;
