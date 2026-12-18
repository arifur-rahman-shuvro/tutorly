"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  COVERAGE_LEVELS, COVERAGE_MAX, DEFAULT_SPEC, BATCH_SIZE, MATERIAL_MAX, PROMPT_TYPES, buildPrompt, type PromptSpec,
} from "@/lib/ai-prompt";

const STORE = "tutorly.promptSpec";
const LANGS = ["English", "Bangla", "Banglish (Bangla in English letters)"];

function load(): PromptSpec {
  try {
    const raw = window.localStorage.getItem(STORE);
    if (raw) return { ...DEFAULT_SPEC, ...(JSON.parse(raw) as Partial<PromptSpec>), material: "" };
  } catch { /* storage unavailable: start blank */ }
  return DEFAULT_SPEC;
}

function Text({ id, label, value, onChange, placeholder }: { id: string; label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <input id={id} className="input" value={value} placeholder={placeholder} autoCapitalize="off" onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div>
      <div className="label">{label}</div>
      <div className="tabs" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={value === o.value} aria-selected={value === o.value} onClick={() => onChange(o.value)} className="tab">{o.label}</button>
        ))}
      </div>
    </div>
  );
}

/** Builds a ready-to-paste prompt for an AI chat. Same wording as Learivo's prompt maker. */
export function PromptMaker() {
  const [spec, setSpec] = useState<PromptSpec>(DEFAULT_SPEC);
  const [copied, setCopied] = useState<"ok" | "fail" | null>(null);
  // Load saved form values after the first render so the server and browser markup match.
  useEffect(() => setSpec(load()), []);

  const set = <K extends keyof PromptSpec>(k: K, v: PromptSpec[K]) =>
    setSpec((s) => {
      const next = { ...s, [k]: v };
      try { window.localStorage.setItem(STORE, JSON.stringify({ ...next, material: "" })); } catch { /* ignore */ }
      return next;
    });
  const prompt = buildPrompt(spec);
  const convert = spec.mode === "convert";

  async function copy() {
    try { await navigator.clipboard.writeText(prompt); setCopied("ok"); } catch { setCopied("fail"); }
    setTimeout(() => setCopied(null), 2500);
  }

  return (
    <div className="space-y-4">
      <fieldset className="space-y-1.5 text-sm">
        <legend className="mb-1 font-semibold">What do you want the AI to do?</legend>
        <label className="flex min-h-[36px] items-center gap-2"><input type="radio" name="pm-mode" checked={!convert} onChange={() => set("mode", "create")} className="h-4 w-4 accent-[rgb(var(--brand))]" /> Write new questions (from a topic, notes or pages)</label>
        <label className="flex min-h-[36px] items-center gap-2"><input type="radio" name="pm-mode" checked={convert} onChange={() => set("mode", "convert")} className="h-4 w-4 accent-[rgb(var(--brand))]" /> Copy existing questions (from photos, PDF or text)</label>
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <Text id="pm-subject" label="Subject" value={spec.subject} onChange={(v) => set("subject", v)} placeholder="Physics" />
        <Text id="pm-chapter" label="Chapter" value={spec.chapter} onChange={(v) => set("chapter", v)} placeholder="Motion" />
        <Text id="pm-topic" label="Topic" value={spec.topic} onChange={(v) => set("topic", v)} />
        <Text id="pm-subtopic" label="Subtopic" value={spec.subtopic} onChange={(v) => set("subtopic", v)} />
        <Text id="pm-exam" label="Exam name" value={spec.examName} onChange={(v) => set("examName", v)} placeholder="HSC, SSC, Admission…" />
        <Text id="pm-inst" label="Institution" value={spec.institution} onChange={(v) => set("institution", v)} />
        <Text id="pm-year" label="Exam year" value={spec.examYear} onChange={(v) => set("examYear", v)} placeholder="2024" />
        <Text id="pm-source" label="Source" value={spec.source} onChange={(v) => set("source", v)} placeholder="Book or past paper" />
        <Text id="pm-tags" label="Focus areas (comma separated)" value={spec.tags} onChange={(v) => set("tags", v)} placeholder="numericals, board questions" />
        <Text id="pm-level" label="Level" value={spec.level} onChange={(v) => set("level", v)} placeholder="Class 10, HSC 1st year" />
      </div>

      <fieldset className="text-sm">
        <legend className="mb-1 font-semibold">Question types (none ticked = a mix)</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {PROMPT_TYPES.map((t) => (
            <label key={t.id} className="flex min-h-[36px] items-center gap-2">
              <input type="checkbox" checked={spec.types.includes(t.id)} className="h-4 w-4 accent-[rgb(var(--brand))]"
                onChange={(e) => set("types", e.target.checked ? [...spec.types, t.id] : spec.types.filter((x) => x !== t.id))} />
              {t.label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        {!convert && <Seg label="How many questions" value={spec.autoCount ? "ai" : "number"} options={[{ value: "number", label: "I choose" }, { value: "ai", label: "AI decides" }]} onChange={(v) => set("autoCount", v === "ai")} />}
        {!convert && !spec.autoCount && (
          <div>
            <label htmlFor="pm-count" className="label">Number of questions</label>
            <input id="pm-count" type="number" min={1} max={200} className="input" value={spec.count} onChange={(e) => set("count", Number(e.target.value))} />
          </div>
        )}
        {!convert && spec.autoCount && (
          <div className="space-y-1.5 sm:col-span-2">
            <Seg label="How deep" value={spec.coverage} options={COVERAGE_LEVELS.map((c) => ({ value: c.id, label: c.label }))} onChange={(v) => set("coverage", v)} />
            <p className="text-sm text-muted">{COVERAGE_LEVELS.find((c) => c.id === spec.coverage)?.hint}. The AI first lists every point of the topic with how many questions each deserves (up to {COVERAGE_MAX} in total), then writes them in batches of {BATCH_SIZE}, and finishes with a coverage check. Use this for whole chapters and topics.</p>
          </div>
        )}
        <Seg label="Options per question" value={String(spec.optionCount)} options={[{ value: "auto", label: "Auto" }, { value: "2", label: "2" }, { value: "3", label: "3" }, { value: "4", label: "4" }, { value: "5", label: "5" }]} onChange={(v) => set("optionCount", v === "auto" ? "auto" : (Number(v) as 2 | 3 | 4 | 5))} />
        <div>
          <label htmlFor="pm-diff" className="label">Difficulty</label>
          <select id="pm-diff" className="input" value={String(spec.difficulty)} onChange={(e) => set("difficulty", e.target.value === "mixed" ? "mixed" : (Number(e.target.value) as 1 | 2 | 3 | 4 | 5))}>
            <option value="mixed">Mixed (the AI decides each question)</option>
            <option value="1">1 Very easy</option><option value="2">2 Easy</option><option value="3">3 Medium</option><option value="4">4 Hard</option><option value="5">5 Very hard</option>
          </select>
        </div>
        {!convert && (
          <div>
            <label htmlFor="pm-style" className="label">Question style</label>
            <select id="pm-style" className="input" value={spec.style} onChange={(e) => set("style", e.target.value as PromptSpec["style"])}>
              <option value="exam">Exam simulation (matches the real exam you name)</option>
              <option value="recall">Direct questions (no cases)</option>
              <option value="scenario">Mostly cases (scenario based)</option>
            </select>
          </div>
        )}
        <Seg label="Explanations" value={spec.explanation} options={[{ value: "none", label: "None" }, { value: "short", label: "Short" }, { value: "detailed", label: "Detailed" }]} onChange={(v) => set("explanation", v)} />
        <div>
          <label htmlFor="pm-ql" className="label">Question language</label>
          <select id="pm-ql" className="input" value={spec.questionLanguage} onChange={(e) => set("questionLanguage", e.target.value)}>{LANGS.map((l) => <option key={l}>{l}</option>)}</select>
        </div>
        <div>
          <label htmlFor="pm-el" className="label">Explanation language</label>
          <select id="pm-el" className="input" value={spec.explanationLanguage} onChange={(e) => set("explanationLanguage", e.target.value)}>{LANGS.map((l) => <option key={l}>{l}</option>)}</select>
        </div>
      </div>

      <Text id="pm-extra" label="Anything else for the AI (optional)" value={spec.extra} onChange={(v) => set("extra", v)} placeholder="Focus on numerical problems" />

      <div>
        <label htmlFor="pm-material" className="label">{convert ? "Paste the questions to copy (optional)" : "Make questions from my notes (optional)"}</label>
        <textarea id="pm-material" className="input" rows={4} value={spec.material} maxLength={MATERIAL_MAX}
          placeholder={convert ? "Paste the text of the questions here" : "Paste a chapter, lecture notes or a summary. The questions will come only from this text."}
          onChange={(e) => set("material", e.target.value)} />
        <p className="hint">{spec.material.length.toLocaleString()} of {MATERIAL_MAX.toLocaleString()} characters. Not remembered after you close this.</p>
      </div>

      <section aria-label="Your prompt" className="space-y-2">
        <h3 className="text-base font-semibold">Your prompt</h3>
        <pre tabIndex={0} className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-2xl border border-line bg-sunken/70 p-3 font-mono text-xs">{prompt}</pre>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={cn("btn btn-primary")} onClick={() => void copy()}>{copied === "ok" ? <><Check size={16} aria-hidden /> Copied</> : <><Copy size={16} aria-hidden /> Copy prompt</>}</button>
          <button type="button" className="btn btn-ghost" onClick={() => { setSpec(DEFAULT_SPEC); try { window.localStorage.removeItem(STORE); } catch { /* ignore */ } }}>Reset form</button>
          {copied === "fail" && <span role="alert" className="text-sm text-bad">Could not copy. Select the prompt and copy it by hand.</span>}
        </div>
        <ol className="list-decimal space-y-0.5 pl-5 text-sm text-muted">
          <li>Open your AI chat and paste this prompt.</li>
          <li>{convert ? "Attach your photos, screenshots or PDF in the same message, then send." : "Attach notes or pages if you want, or just send it."}</li>
          <li>Copy the JSON it replies with and paste it in &ldquo;Add questions&rdquo; above.</li>
          <li>If it stops early, reply &ldquo;continue&rdquo; and add each part.</li>
        </ol>
      </section>
    </div>
  );
}
