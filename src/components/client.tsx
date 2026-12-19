"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { AlertTriangle, Moon, Sun } from "lucide-react";
import { AnimatedSymbol } from "@/components/brand/TutorlyLoader";
import { cn } from "@/lib/utils";

export function SubmitButton({ children, className, pendingText }: { children: ReactNode; className?: string; pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={cn("btn btn-primary", className)}>
      {pending ? <AnimatedSymbol size={18} tone="current" /> : null}
      {pending && pendingText ? pendingText : children}
    </button>
  );
}

/** Submit button that asks for confirmation (in an accessible dialog) before submitting. */
export function ConfirmButton({ children, message, className }: { children: ReactNode; message: string; className?: string }) {
  const { pending } = useFormStatus();
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    ok.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <>
      <button ref={btn} type="submit" disabled={pending} className={cn("btn btn-danger btn-sm", className)}
        onClick={(e) => { e.preventDefault(); setOpen(true); }}>
        {pending ? <AnimatedSymbol size={16} tone="current" /> : null}
        {children}
      </button>
      {open && (
        <div className="no-print fixed inset-0 z-50 grid place-items-center p-4" role="alertdialog" aria-modal="true" aria-label="Please confirm">
          <button type="button" className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" aria-label="Cancel" onClick={() => setOpen(false)} />
          <div className="pop-in glass-strong relative w-full max-w-sm rounded-3xl p-5 shadow-pop">
            <span className="mb-3 grid h-11 w-11 place-items-center rounded-2xl bg-bad/10 text-bad"><AlertTriangle size={22} aria-hidden /></span>
            <p className="text-base font-semibold">Are you sure?</p>
            <p className="mt-1 text-sm text-muted">{message}</p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => setOpen(false)}>Cancel</button>
              <button ref={ok} type="button" className="btn btn-danger-solid"
                onClick={() => { setOpen(false); const b = btn.current; b?.form?.requestSubmit(b); }}>Yes, continue</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  return (
    <button
      type="button"
      className="btn btn-ghost btn-icon btn-sm"
      title="Toggle theme"
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      onClick={() => {
        const next = !dark;
        setDark(next);
        document.documentElement.classList.toggle("dark", next);
        try {
          localStorage.setItem("theme", next ? "dark" : "light");
        } catch {}
      }}
    >
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}

type PickGroup = { id: string; name: string; count?: number };
type PickStudent = { id: string; name: string; code: string };

/**
 * Reusable "who gets this?" picker used by notes, notices, exams and homework.
 * Submits checkbox values: "all", "group:<id>", "student:<id>".
 */
export function AssignPicker({
  groups, students, selected = [], dynamicAll, name = "targets",
}: { groups: PickGroup[]; students: PickStudent[]; selected?: string[]; dynamicAll: boolean; name?: string }) {
  // With only one student there is nobody else to choose, so a new item starts assigned to that student.
  const only = selected.length === 0 && students.length === 1 ? ["student:" + students[0].id] : selected;
  const [sel, setSel] = useState<Set<string>>(new Set(only));
  const [q, setQ] = useState("");
  const toggle = (v: string, on: boolean) =>
    setSel((s) => {
      const n = new Set(s);
      on ? n.add(v) : n.delete(v);
      return n;
    });
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return students.filter((s) => !t || s.name.toLowerCase().includes(t) || s.code.toLowerCase().includes(t));
  }, [students, q]);
  const nGroups = [...sel].filter((v) => v.startsWith("group:")).length;
  const nStudents = [...sel].filter((v) => v.startsWith("student:")).length;
  const allStudents = students.length > 0 && students.every((s) => sel.has("student:" + s.id));

  return (
    <fieldset className="rounded-lg border border-line p-3">
      <legend className="px-1 text-[13px] font-medium">Assign to</legend>
      <div className="space-y-3">
        {dynamicAll ? (
          <label className="flex min-h-[36px] items-center gap-2 text-sm">
            <input type="checkbox" name={name} value="all" checked={sel.has("all")} onChange={(e) => toggle("all", e.target.checked)} className="h-4 w-4 accent-[rgb(var(--brand))]" />
            <span>All active students <span className="text-muted">(including students added later)</span></span>
          </label>
        ) : (
          <label className="flex min-h-[36px] items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={allStudents}
              onChange={(e) => setSel((s) => {
                const n = new Set(s);
                students.forEach((st) => (e.target.checked ? n.add("student:" + st.id) : n.delete("student:" + st.id)));
                return n;
              })}
              className="h-4 w-4 accent-[rgb(var(--brand))]"
            />
            <span>All active students <span className="text-muted">(selects each student now)</span></span>
          </label>
        )}

        {groups.length > 0 && (
          <div>
            <div className="mb-1 text-xs font-medium uppercase tracking-wide text-muted">Groups</div>
            <div className="flex flex-wrap gap-2">
              {groups.map((g) => (
                <label key={g.id} className={cn("flex min-h-[36px] cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm", sel.has("group:" + g.id) ? "border-brand bg-brand/10" : "border-line")}>
                  <input type="checkbox" name={name} value={"group:" + g.id} checked={sel.has("group:" + g.id)} onChange={(e) => toggle("group:" + g.id, e.target.checked)} className="h-4 w-4 accent-[rgb(var(--brand))]" />
                  {g.name}
                  {g.count != null ? <span className="text-xs text-muted">{g.count}</span> : null}
                </label>
              ))}
            </div>
          </div>
        )}

        {students.length > 0 && (
          <details className="group" open={nStudents > 0 && nStudents < 6}>
            <summary className="cursor-pointer select-none text-xs font-medium uppercase tracking-wide text-muted">Individual students ({nStudents} selected)</summary>
            <input type="search" className="input mt-2" placeholder="Search by name or ID" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search students" />
            <div className="mt-2 max-h-56 space-y-0.5 overflow-auto rounded-lg border border-line p-1">
              {students.map((s) => (
                <label key={s.id} className={cn("flex min-h-[36px] cursor-pointer items-center gap-2 rounded px-2 text-sm hover:bg-sunken", !shown.includes(s) && "hidden")}>
                  <input type="checkbox" name={name} value={"student:" + s.id} checked={sel.has("student:" + s.id)} onChange={(e) => toggle("student:" + s.id, e.target.checked)} className="h-4 w-4 accent-[rgb(var(--brand))]" />
                  <span>{s.name}</span>
                  <span className="ml-auto text-xs text-muted">{s.code}</span>
                </label>
              ))}
            </div>
          </details>
        )}
        <p className="text-xs text-muted" aria-live="polite">
          {sel.has("all") ? "Everyone active" : `${nGroups} group${nGroups === 1 ? "" : "s"}, ${nStudents} student${nStudents === 1 ? "" : "s"} selected`}
        </p>
      </div>
    </fieldset>
  );
}

/** Shrinks a chosen photo to ~300 KB in the browser, so uploads stay fast and storage stays tiny. */
export function ImageInput({ name, label = "Attach an image (optional)" }: { name: string; label?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [info, setInfo] = useState("");

  async function compress(file: File) {
    if (!file.type.startsWith("image/")) return setInfo("Please choose an image.");
    setInfo("Preparing image…");
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bmp.width * scale);
      canvas.height = Math.round(bmp.height * scale);
      canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      let quality = 0.75;
      let blob: Blob | null = null;
      for (let i = 0; i < 4; i++) {
        blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
        if (blob && blob.size < 400 * 1024) break;
        quality -= 0.15;
      }
      if (!blob) throw new Error("no blob");
      const out = new File([blob], "photo.jpg", { type: "image/jpeg" });
      const dt = new DataTransfer();
      dt.items.add(out);
      if (ref.current) ref.current.files = dt.files;
      setInfo(`Ready (${Math.round(out.size / 1024)} KB)`);
    } catch {
      setInfo("Could not read that image. Try another one.");
      if (ref.current) ref.current.value = "";
    }
  }

  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input ref={ref} id={name} name={name} type="file" accept="image/*" className="input py-2 file:mr-3 file:rounded-md file:border-0 file:bg-sunken file:px-3 file:py-1.5 file:text-sm"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void compress(f); else setInfo(""); }} />
      {info ? <p className="hint" aria-live="polite">{info}</p> : null}
    </div>
  );
}

/** Live-filter helper for long tables: hides rows whose text does not match. */
export function TableFilter({ targetId, placeholder = "Filter…" }: { targetId: string; placeholder?: string }) {
  return (
    <input
      type="search"
      className="input max-w-xs"
      placeholder={placeholder}
      aria-label={placeholder}
      onChange={(e) => {
        const t = e.target.value.trim().toLowerCase();
        document.querySelectorAll<HTMLElement>(`#${targetId} [data-row]`).forEach((r) => {
          r.classList.toggle("hidden", !!t && !(r.textContent ?? "").toLowerCase().includes(t));
        });
      }}
    />
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {}
      }}
    >
      {done ? "Copied" : label}
    </button>
  );
}

export function PrintButton({ label = "Print" }: { label?: string }) {
  return <button type="button" className="btn btn-sm no-print" onClick={() => window.print()}>{label}</button>;
}
