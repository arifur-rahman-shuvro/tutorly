// Public-page smoke test: pages load, no horizontal overflow at phone widths, new brand assets are served.
// Usage: SMOKE_URL=http://localhost:3000 node scripts/smoke.mjs   (needs `playwright` + a browser)
import { chromium } from "playwright";

const base = process.env.SMOKE_URL ?? "http://localhost:3000";
const widths = [320, 375, 430, 1280];
const pages = ["/login", "/login/forgot"];
let failed = 0;
const fail = (m) => { failed++; console.error("FAIL", m); };

const b = await chromium.launch();
for (const w of widths) {
  const ctx = await b.newContext({ viewport: { width: w, height: 760 } });
  const p = await ctx.newPage();
  const bad = [];
  p.on("response", (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  for (const path of pages) {
    await p.goto(base + path);
    await p.waitForLoadState("networkidle");
    const o = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, h1: document.querySelector("h1")?.textContent }));
    if (o.sw > o.cw) fail(`${path} overflows at ${w}px (${o.sw} > ${o.cw})`);
    if (!o.h1) fail(`${path} has no h1`);
  }
  if (bad.length) fail(`broken requests at ${w}px: ${bad.join(", ")}`);
  await ctx.close();
}
const ctx = await b.newContext();
const manifest = await (await ctx.request.get(base + "/manifest.webmanifest")).json();
for (const i of manifest.icons) { const r = await ctx.request.get(base + i.src); if (r.status() !== 200) fail(`icon ${i.src} -> ${r.status()}`); }
for (const old of ["/icon.svg", "/icons/icon-192.png"]) { const r = await ctx.request.get(base + old); if (r.status() === 200) fail(`legacy asset still served: ${old}`); }
const gate = await ctx.request.get(base + "/teacher", { maxRedirects: 0 });
if (gate.status() < 300 || gate.status() > 399) fail(`/teacher should redirect to login when signed out, got ${gate.status()}`);
await b.close();
if (failed) { console.error(`${failed} check(s) failed`); process.exit(1); }
console.log("smoke ok");
