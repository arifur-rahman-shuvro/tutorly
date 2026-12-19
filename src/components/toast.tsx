"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, X } from "lucide-react";

/** Success feedback as a short-lived toast (bottom, above the mobile nav). Removes ?ok= so a refresh does not show it again. */
export function SuccessToast({ message }: { message: string }) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    setOpen(true);
    try {
      const u = new URL(window.location.href);
      if (u.searchParams.has("ok")) { u.searchParams.delete("ok"); window.history.replaceState(null, "", u.pathname + (u.search ? u.search : "") + u.hash); }
    } catch { /* ignore */ }
    const t = setTimeout(() => setOpen(false), 4500);
    return () => clearTimeout(t);
  }, [message]);
  if (!open) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[60] flex justify-center px-4 md:bottom-6">
      <div role="status" aria-live="polite" className="pop-in glass-strong pointer-events-auto flex max-w-md items-start gap-2 rounded-2xl border border-good/30 px-4 py-3 text-sm shadow-pop">
        <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-good" aria-hidden />
        <span className="min-w-0 flex-1">{message}</span>
        <button type="button" onClick={() => setOpen(false)} aria-label="Dismiss" className="-mr-1 grid h-6 w-6 shrink-0 place-items-center rounded-md text-muted hover:bg-sunken"><X size={14} aria-hidden /></button>
      </div>
    </div>
  );
}
