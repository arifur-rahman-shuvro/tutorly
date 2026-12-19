"use client";
import { useState } from "react";

export function PasswordField({ id = "password", name = "password", autoComplete = "current-password" }: { id?: string; name?: string; autoComplete?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input id={id} name={name} type={show ? "text" : "password"} className="input pr-16" autoComplete={autoComplete} required />
      <button type="button" onClick={() => setShow((v) => !v)} aria-pressed={show}
        className="absolute inset-y-0 right-2 my-auto h-10 min-w-[44px] rounded-lg px-2 text-xs font-medium text-muted hover:text-ink">
        {show ? "Hide" : "Show"}
      </button>
    </div>
  );
}
