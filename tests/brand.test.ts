import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { ANIMATION, PIECES } from "../src/lib/brand/animation-config.ts";

// Official master paths (public/brand/symbols/symbol-indigo.svg)
const MASTER: Record<string, number[][]> = {
  "outer-left": [[0,0],[288,0],[288,76],[76,76],[76,212],[0,212]],
  "outer-right": [[312,0],[600,0],[600,212],[524,212],[524,76],[312,76]],
  "inner-left": [[100,100],[288,100],[288,440],[212,440],[212,176],[100,176]],
  "inner-right": [[312,100],[500,100],[500,176],[388,176],[388,440],[312,440]],
  "base-bar": [[171,464],[429,464],[429,540],[171,540]],
};
const inPoly = (x: number, y: number, poly: number[][]) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};

test("animation rectangles at rest equal the official master geometry exactly", () => {
  for (let x = 0.5; x < 600; x += 1) for (let y = 0.5; y < 540; y += 1) {
    const master = Object.values(MASTER).some((p) => inPoly(x, y, p));
    const rects = PIECES.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
    assert.equal(rects, master, `mismatch at ${x},${y}`);
  }
});

test("timing is 0.4s morph + 0.4s return + 0.5s still hold = 1.3s", () => {
  assert.equal(ANIMATION.duration, 1.3);
  assert.equal(ANIMATION.morphSeconds + ANIMATION.holdSeconds, 1.3);
  const css = readFileSync("src/app/globals.css", "utf8");
  assert.match(css, /--tl-dur, 1\.3s/);
  const peak = (0.4 / 1.3) * 100, back = (0.8 / 1.3) * 100;
  const frames = [...css.matchAll(/@keyframes tl-[\w-]+ \{ 0%, ([\d.]+)%, 100% \{ transform: none; \} ([\d.]+)% \{/g)];
  assert.ok(frames.length >= 6);
  for (const f of frames) {
    assert.ok(Math.abs(Number(f[1]) - back) < 0.001, "restored at 0.8s");
    assert.ok(Math.abs(Number(f[2]) - peak) < 0.001, "peak at 0.4s");
  }
  // no per-piece delays/staggering
  assert.doesNotMatch(css.slice(css.indexOf(".tl-sym")), /animation-delay: (?!var\(--tl-delay)/);
});

test("no legacy logo remains and every referenced icon exists", () => {
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
  const files = [...walk("src"), ...walk("public")].filter((f) => /\.(tsx?|css|svg|json|webmanifest)$/.test(f));
  for (const f of files) {
    const t = readFileSync(f, "utf8");
    assert.doesNotMatch(t, /#145e58|M9 10h14M16 10v13|id="tl-g"/, `legacy logo in ${f}`);
  }
  assert.ok(!existsSync("public/icon.svg") && !existsSync("public/icons"));
  const refs = [...(readFileSync("src/app/manifest.webmanifest/route.ts", "utf8") + readFileSync("src/app/layout.tsx", "utf8")).matchAll(/"(\/brand\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(refs.length >= 6);
  for (const r of refs) assert.ok(existsSync(join("public", r)), `missing ${r}`);
});
