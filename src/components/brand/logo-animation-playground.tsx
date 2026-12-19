"use client";

import { useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { TutorlyLogo } from "./TutorlyLogo";
import { AnimatedSymbol, TutorlyLoader } from "./TutorlyLoader";
import { ANIMATION, PIECES } from "@/lib/brand/animation-config";

const GROUPS = ["outer-left", "outer-right", "inner-left", "inner-right", "base-bar"] as const;

function Panel({ dark, children, className = "" }: { dark?: boolean; children: React.ReactNode; className?: string }) {
  return (
    <div className={`${dark ? "dark" : ""} rounded-2xl border border-line p-5 ${className}`} style={{ background: dark ? "#101C2C" : "#FFFFFF" }}>
      {children}
    </div>
  );
}

export function LogoAnimationPlayground() {
  const [run, setRun] = useState(0);
  const [paused, setPaused] = useState(false);
  const [dur, setDur] = useState<number>(ANIMATION.duration);
  const frames = [0, 0.12, 0.3, 0.5, 0.75, 0.92];

  return (
    <div className="space-y-6">
      <div className="card flex flex-wrap items-center gap-3">
        <button className="btn btn-sm" onClick={() => setPaused((p) => !p)}>{paused ? <Play size={14} /> : <Pause size={14} />} {paused ? "Play" : "Pause"}</button>
        <button className="btn btn-sm" onClick={() => { setRun((r) => r + 1); setPaused(false); }}><RotateCcw size={14} /> Replay</button>
        <label className="flex items-center gap-2 text-sm">Cycle <input type="range" min={1.2} max={5} step={0.1} value={dur} onChange={(e) => setDur(Number(e.target.value))} /> <span className="tabular-nums">{dur.toFixed(1)}s</span></label>
      </div>

      <section className="grid gap-4 md:grid-cols-3">
        <Panel><div className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">1 · Static master</div><div className="grid place-items-center py-6"><TutorlyLogo variant="mark" size={140} tone="indigo" /></div></Panel>
        <Panel><div className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">2 · Animated (light)</div><div className="grid place-items-center py-6"><AnimatedSymbol key={`l${run}`} size={140} tone="indigo" paused={paused} duration={dur} /></div></Panel>
        <Panel dark><div className="mb-3 text-xs font-semibold uppercase tracking-wider text-white/60">3 · Animated (dark)</div><div className="grid place-items-center py-6"><AnimatedSymbol key={`d${run}`} size={140} tone="white" paused={paused} duration={dur} /></div></Panel>
      </section>

      <section className="card">
        <h2 className="mb-1 text-lg font-semibold">Storyboard (one cycle, frozen keyframes)</h2>
        <p className="mb-4 text-sm text-muted">Rest → all nine rectangles move together → hold → return to the exact original geometry.</p>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {frames.map((f) => (
            <div key={f} className="rounded-xl border border-line bg-white p-3 text-center">
              <div className="grid place-items-center py-2"><AnimatedSymbol size={72} tone="indigo" at={f} duration={dur} /></div>
              <div className="text-[11px] tabular-nums text-muted">{Math.round(f * 100)}%</div>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <h2 className="mb-4 text-lg font-semibold">Individual components (each alone)</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {GROUPS.map((g) => (
            <div key={g} className="rounded-xl border border-line bg-white p-3 text-center">
              <div className="grid place-items-center py-2"><AnimatedSymbol key={`${g}${run}`} size={84} tone="indigo" only={g} paused={paused} duration={dur} /></div>
              <div className="text-xs font-medium text-muted">{g}</div>
            </div>
          ))}
        </div>
        <ul className="mt-4 grid gap-1 text-sm text-muted sm:grid-cols-2">
          {PIECES.map((p) => <li key={p.cls}><span className="font-medium text-ink">{p.group}</span> · {p.motion}</li>)}
        </ul>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <Panel>
          <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">Sizes (light)</div>
          <div className="flex items-end gap-6">{[20, 32, 48, 72, 112].map((s) => <AnimatedSymbol key={`${s}${run}`} size={s} tone="indigo" paused={paused} duration={dur} />)}</div>
        </Panel>
        <Panel dark>
          <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-white/60">Sizes (dark)</div>
          <div className="flex items-end gap-6">{[20, 32, 48, 72, 112].map((s) => <AnimatedSymbol key={`${s}${run}`} size={s} tone="white" paused={paused} duration={dur} />)}</div>
        </Panel>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <Panel><div className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">TutorlyLoader · sm / md with label</div><div className="flex items-center gap-8"><TutorlyLoader size="sm" label="Saving…" /><TutorlyLoader size="md" label="Loading…" className="py-4" /></div></Panel>
        <Panel><div className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Logo variants</div><div className="flex flex-wrap items-center gap-6"><TutorlyLogo variant="tile" size={48} /><TutorlyLogo variant="mark" size={48} /><TutorlyLogo variant="horizontal" size={40} /></div></Panel>
      </section>
    </div>
  );
}
