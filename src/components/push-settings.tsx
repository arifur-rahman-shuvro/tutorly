"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, BellOff, BellRing, Send, X } from "lucide-react";
import { getPushKey, removePushSubscription, savePushMuted, savePushSubscription, sendTestPush } from "@/app/push-actions";
import { cn } from "@/lib/utils";

type State = "loading" | "unsupported" | "denied" | "off" | "on";

function keyToBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Shared logic: register the service worker, ask permission, subscribe, tell the server. */
function usePush() {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setState("unsupported");
    if (Notification.permission === "denied") return setState("denied");
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      setState(sub && Notification.permission === "granted" ? "on" : "off");
    } catch { setState("off"); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  async function enable() {
    setBusy(true); setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const key = await getPushKey();
      const existing = await reg.pushManager.getSubscription();
      const sub = existing ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(key) });
      const r = await savePushSubscription(sub.toJSON());
      if (!r.ok) { setMsg(r.error ?? "Could not turn on notifications."); setState("off"); return; }
      setState("on");
    } catch {
      setMsg("Could not turn on notifications on this device.");
    } finally { setBusy(false); }
  }

  async function disable() {
    setBusy(true); setMsg(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) { await removePushSubscription(sub.endpoint); await sub.unsubscribe(); }
      setState("off");
    } finally { setBusy(false); }
  }

  return { state, busy, msg, setMsg, enable, disable };
}

/** What a push will look like, so people know what they are turning on. */
function Preview() {
  return (
    <div className="rounded-2xl border border-line bg-sunken p-3 text-sm" aria-hidden>
      <div className="flex items-center gap-2 text-xs text-muted"><span className="grid h-4 w-4 place-items-center rounded bg-brand text-[9px] font-bold text-white">T</span>Tutorly · now</div>
      <div className="mt-1 font-semibold">📝 New exam</div>
      <div className="text-muted">Chapter 3 test</div>
      <div className="mt-2 flex gap-2 text-xs font-semibold text-brand"><span>OPEN EXAM</span><span>MARK AS READ</span></div>
    </div>
  );
}

export function PushSettings({ kinds, muted: initialMuted }: { kinds: { kind: string; label: string; hint: string }[]; muted: string[] }) {
  const p = usePush();
  const [muted, setMuted] = useState<string[]>(initialMuted);
  const [testMsg, setTestMsg] = useState<string | null>(null);

  async function toggle(kind: string) {
    const next = muted.includes(kind) ? muted.filter((k) => k !== kind) : [...muted, kind];
    setMuted(next);
    const r = await savePushMuted(next);
    if (!r.ok) setMuted(muted);
  }
  async function test() {
    setTestMsg("Sending…");
    const r = await sendTestPush();
    setTestMsg(r.sent ? "Sent. Check your notification bar." : "Nothing was delivered. Turn notifications off and on again.");
  }

  return (
    <section className="card space-y-4" aria-labelledby="push-h">
      <div className="flex items-start gap-3">
        <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", p.state === "on" ? "bg-brand text-white" : "bg-sunken text-muted")}>
          {p.state === "on" ? <BellRing size={20} aria-hidden /> : <Bell size={20} aria-hidden />}
        </span>
        <div className="min-w-0">
          <h2 id="push-h" className="text-lg font-semibold">Push notifications</h2>
          <p className="text-sm text-muted">Get new exams, homework, notices and answers on this phone, even when Tutorly is closed.</p>
        </div>
      </div>

      {p.state === "unsupported" ? <p className="hint">This browser does not support push notifications. On iPhone, add Tutorly to the Home Screen first. On Android, use Chrome.</p> : null}
      {p.state === "denied" ? <p className="text-sm text-bad">Notifications are blocked for this site. Open your browser's site settings, allow Notifications, then come back here.</p> : null}
      {p.msg ? <p role="alert" className="text-sm text-bad">{p.msg}</p> : null}

      {p.state === "off" || p.state === "loading" ? (
        <>
          <Preview />
          <button type="button" className="btn btn-primary w-full sm:w-auto" onClick={p.enable} disabled={p.busy || p.state === "loading"}>
            <BellRing size={16} aria-hidden /> {p.busy ? "Turning on…" : "Turn on notifications"}
          </button>
        </>
      ) : null}

      {p.state === "on" ? (
        <>
          <p className="flex items-center gap-2 text-sm font-medium text-good"><span className="h-2 w-2 rounded-full bg-good" aria-hidden />On for this device</p>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Tell me about</legend>
            <ul className="divide-y divide-line rounded-xl border border-line">
              {kinds.map((k) => {
                const on = !muted.includes(k.kind);
                return (
                  <li key={k.kind}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-3">
                      <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{k.label}</span><span className="block text-xs text-muted">{k.hint}</span></span>
                      <input type="checkbox" role="switch" checked={on} onChange={() => toggle(k.kind)} className="h-5 w-5 accent-[rgb(var(--brand))]" />
                    </label>
                  </li>
                );
              })}
            </ul>
            <p className="hint mt-2">Muted types still show inside the app. They just do not buzz your phone.</p>
          </fieldset>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn" onClick={test}><Send size={16} aria-hidden /> Send a test</button>
            <button type="button" className="btn btn-ghost" onClick={p.disable} disabled={p.busy}><BellOff size={16} aria-hidden /> Turn off on this device</button>
          </div>
          {testMsg ? <p className="text-sm text-muted" role="status">{testMsg}</p> : null}
        </>
      ) : null}
    </section>
  );
}

/** A dismissible nudge on the home page. Hidden when push is unsupported, already on, blocked, or dismissed. */
export function PushPrompt() {
  const p = usePush();
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    try { setHidden(localStorage.getItem("tutorly.push.dismissed") === "1"); } catch { setHidden(false); }
  }, []);
  if (hidden || p.state !== "off") return null;
  return (
    <div className="pop-in glass relative mb-4 flex items-center gap-3 rounded-2xl p-3 pr-10">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-white"><BellRing size={20} aria-hidden /></span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">Never miss an exam or notice</p>
        <p className="text-xs text-muted">Turn on notifications to get them instantly on this phone.</p>
      </div>
      <button type="button" className="btn btn-primary btn-sm shrink-0" onClick={p.enable} disabled={p.busy}>{p.busy ? "…" : "Turn on"}</button>
      <button type="button" aria-label="Not now" className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-sunken"
        onClick={() => { try { localStorage.setItem("tutorly.push.dismissed", "1"); } catch { /* ignore */ } setHidden(true); }}><X size={14} aria-hidden /></button>
    </div>
  );
}
