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
  const [slow, setSlow] = useState(1); // slow-motion factor for inspection only; real timing is 0.8s + 0.5s
  const dur = ANIMATION.duration * slow;
  const frames = [0, 0.08, 0.15, 0.2308, 0.3077, 0.4, 0.5, 0.6154, 0.8, 1];

  return (
    <div className="space-y-6">
      <div className="card flex flex-wrap items-center gap-3">
        <button className="btn btn-sm" onClick={() => setPaused((p) => !p)}>{paused ? <Play size={14} /> : <Pause size={14} />} {paused ? "Play" : "Pause"}</button>
        <button className="btn btn-sm" onClick={() => { setRun((r) => r + 1); setPaused(false); }}><RotateCcw size={14} /> Replay</button>
        <div className="flex items-center gap-1 text-sm">Speed {[1, 2, 4].map((f) => <button key={f} className={`btn btn-sm ${slow === f ? "btn-primary" : ""}`} onClick={() => setSlow(f)}>{f === 1 ? "Real (1.3s)" : `Slow ×${f}`}</button>)}</div>
        <p className="w-full text-xs text-muted">Timing: 0.4s morph + 0.4s return + 0.5s completely still hold = 1.3s loop. All pieces share one timeline; no delays or offsets.</p>
      </div>

      <section className="grid gap-4 md:grid-cols-3">
        <Panel><div className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">1 · Static master</div><div className="grid place-items-center py-6"><TutorlyLogo variant="mark" size={140} tone="indigo" /></div></Panel>
        <Panel><div className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">2 · Animated (light)</div><div className="grid place-items-center py-6"><AnimatedSymbol key={`l${run}`} size={140} tone="indigo" paused={paused} duration={dur} /></div></Panel>
        <Panel dark><div className="mb-3 text-xs font-semibold uppercase tracking-wider text-white/60">3 · Animated (dark)</div><div className="grid place-items-center py-6"><AnimatedSymbol key={`d${run}`} size={140} tone="white" paused={paused} duration={dur} /></div></Panel>
      </section>

      <section className="card">
        <h2 className="mb-1 text-lg font-semibold">Storyboard (one 1.3s loop)</h2>
        <p className="mb-4 text-sm text-muted">Frames at 0.00s (rest) → 0.40s (peak) → 0.80s (restored) → 0.80–1.30s (still hold). Inner stepped shapes keep their identity (┐ flips to ┘, mirrored on the right); outer corners extend; base bar stretches.</p>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
          {frames.map((f) => (
            <div key={f} className="rounded-xl border border-line bg-white p-3 text-center">
              <div className="grid place-items-center py-2"><AnimatedSymbol size={72} tone="indigo" at={f} duration={dur} /></div>
              <div className="text-[11px] tabular-nums text-muted">{(f * ANIMATION.duration).toFixed(2)}s</div>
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
