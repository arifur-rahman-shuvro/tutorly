"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, BellOff, BellRing, Check, Send, Smartphone, Trash2, X } from "lucide-react";
import { getPushKey, removeDevice, removePushSubscription, savePushPrefs, savePushSubscription, sendTestPush, type PushPrefsInput } from "@/app/push-actions";
import { KIND_LABELS, KINDS_FOR, renderNotification, type Lang, type Role } from "@/lib/notification-templates";
import { cn } from "@/lib/utils";

type State = "loading" | "unsupported" | "denied" | "off" | "on";
export type Device = { id: string; endpoint: string; user_agent: string | null; created_at: string; last_ok_at: string | null };

function keyToBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function deviceName(ua: string | null) {
  if (!ua) return "Unknown device";
  const os = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iPhone/iPad" : /Windows/i.test(ua) ? "Windows" : /Mac OS/i.test(ua) ? "Mac" : /Linux/i.test(ua) ? "Linux" : "";
  const br = /Edg\//.test(ua) ? "Edge" : /SamsungBrowser/i.test(ua) ? "Samsung Internet" : /Firefox/i.test(ua) ? "Firefox" : /Chrome/i.test(ua) ? "Chrome" : /Safari/i.test(ua) ? "Safari" : "Browser";
  return os ? `${br} on ${os}` : br;
}

/** Shared logic: register the service worker, ask permission (only when the person taps), subscribe, tell the server. */
function usePush() {
  const [state, setState] = useState<State>("loading");
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setState("unsupported");
    if (Notification.permission === "denied") { setEndpoint(null); return setState("denied"); }
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      setEndpoint(sub?.endpoint ?? null);
      setState(sub && Notification.permission === "granted" ? "on" : "off");
    } catch { setState("off"); }
  }, []);

  useEffect(() => {
    void refresh();
    // Stay in step with the browser: the person may change the permission in browser settings and come back.
    const onShow = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onShow);
    let status: PermissionStatus | null = null;
    navigator.permissions?.query({ name: "notifications" as PermissionName }).then((s) => { status = s; s.onchange = () => void refresh(); }).catch(() => {});
    return () => { document.removeEventListener("visibilitychange", onShow); if (status) status.onchange = null; };
  }, [refresh]);

  async function enable() {
    setBusy(true); setMsg(null);
    try {
      const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const key = await getPushKey();
      const existing = await reg.pushManager.getSubscription();
      const sub = existing ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(key) });
      const r = await savePushSubscription(sub.toJSON());
      if (!r.ok) { setMsg(r.error ?? "Could not turn on notifications."); setState("off"); return; }
      setEndpoint(sub.endpoint); setState("on");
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
      setEndpoint(null); setState("off");
    } finally { setBusy(false); }
  }

  return { state, endpoint, busy, msg, enable, disable, refresh };
}

function Preview({ lang }: { lang: Lang }) {
  const r = renderNotification({ kind: "exam", title: "", params: { item: lang === "bn" ? "অধ্যায় ৩ পরীক্ষা" : "Chapter 3 test", type: "exam" } }, lang);
  return (
    <div className="rounded-2xl border border-line bg-sunken p-3 text-sm" aria-hidden>
      <div className="flex items-center gap-2 text-xs text-muted"><span className="grid h-4 w-4 place-items-center rounded bg-brand text-[9px] font-bold text-white">T</span>Tutorly · {lang === "bn" ? "এখন" : "now"}</div>
      <div className="mt-1 font-semibold">{r.emoji} {r.title}</div>
      <div className="text-muted">{r.body}</div>
      <div className="mt-2 flex gap-3 text-xs font-semibold uppercase text-brand"><span>{r.open}</span><span>{lang === "bn" ? "পড়া হয়েছে" : "Mark as read"}</span></div>
    </div>
  );
}

function Switch({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <label className={cn("flex cursor-pointer items-center gap-3 px-3 py-3", disabled && "opacity-50")}>
      <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{label}</span>{hint ? <span className="block text-xs text-muted">{hint}</span> : null}</span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 accent-[rgb(var(--brand))]" />
    </label>
  );
}

const TZ_CHOICES = ["Asia/Dhaka", "Asia/Kolkata", "Asia/Dubai", "Asia/Riyadh", "Asia/Kuala_Lumpur", "Europe/London", "America/New_York", "UTC"];

export function PushSettings({ role, initial, devices }: { role: Role; initial: PushPrefsInput; devices: Device[] }) {
  const p = usePush();
  const [v, setV] = useState<PushPrefsInput>(initial);
  const [saved, setSaved] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [list, setList] = useState<Device[]>(devices);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lang = v.lang;
  const kinds = KINDS_FOR[role];

  function change(patch: Partial<PushPrefsInput>) {
    const next = { ...v, ...patch };
    setV(next); setSaved("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const r = await savePushPrefs(next);
      setSaved(r.ok ? "saved" : "error");
    }, 500);
  }
  const toggleKind = (k: string) => change({ muted: v.muted.includes(k) ? v.muted.filter((x) => x !== k) : [...v.muted, k] });

  async function test() {
    setTestMsg(lang === "bn" ? "পাঠানো হচ্ছে…" : "Sending…");
    const r = await sendTestPush();
    setTestMsg(r.sent ? (lang === "bn" ? "পাঠানো হয়েছে। নোটিফিকেশন বার দেখুন।" : "Sent. Check your notification bar.") : lang === "bn" ? "পৌঁছায়নি। বন্ধ করে আবার চালু করুন।" : "Nothing was delivered. Turn notifications off and on again.");
  }
  async function dropDevice(d: Device) {
    await removeDevice(d.id);
    setList((l) => l.filter((x) => x.id !== d.id));
    if (d.endpoint === p.endpoint) await p.disable();
  }

  const browserTz = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "Asia/Dhaka";
  const tzs = Array.from(new Set([v.tz, browserTz, ...TZ_CHOICES]));
  const L = (en: string, bn: string) => (lang === "bn" ? bn : en);
  const on = p.state === "on";

  return (
    <section className="card space-y-5" aria-labelledby="push-h">
      <div className="flex items-start gap-3">
        <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", on ? "bg-brand text-white" : "bg-sunken text-muted")}>{on ? <BellRing size={20} aria-hidden /> : <Bell size={20} aria-hidden />}</span>
        <div className="min-w-0 flex-1">
          <h2 id="push-h" className="text-lg font-semibold">{L("Notifications", "নোটিফিকেশন")}</h2>
          <p className="text-sm text-muted">{L("Alerts on this phone, even when Tutorly is closed. Everything is always saved in your Notifications page.", "অ্যাপ বন্ধ থাকলেও এই ফোনে জানানো হয়। সবকিছু সবসময় Notifications পেজে জমা থাকে।")}</p>
        </div>
        <div className="flex shrink-0 gap-1 text-xs" role="group" aria-label="Language">
          {(["en", "bn"] as const).map((l) => <button key={l} type="button" aria-pressed={lang === l} onClick={() => change({ lang: l })} className={cn("rounded-lg px-2 py-1 font-medium", lang === l ? "bg-brand text-white" : "bg-sunken text-muted")}>{l === "en" ? "EN" : "বাংলা"}</button>)}
        </div>
      </div>

      {/* Permission status */}
      <div className="rounded-xl border border-line p-3 text-sm">
        <p className="flex items-center gap-2 font-medium">
          <span className={cn("h-2 w-2 rounded-full", on ? "bg-good" : p.state === "denied" ? "bg-bad" : "bg-muted")} aria-hidden />
          {on ? L("On for this device", "এই ডিভাইসে চালু") : p.state === "denied" ? L("Blocked in your browser", "ব্রাউজারে বন্ধ করা আছে") : p.state === "unsupported" ? L("Not supported here", "এখানে সাপোর্ট নেই") : p.state === "loading" ? "…" : L("Off on this device", "এই ডিভাইসে বন্ধ")}
        </p>
        {p.state === "denied" ? (
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
            <li>{L("Tap the lock or settings icon next to the address bar.", "অ্যাড্রেস বারের পাশের তালা বা সেটিংস আইকনে ট্যাপ করুন।")}</li>
            <li>{L("Open Permissions, then Notifications, and choose Allow.", "Permissions, তারপর Notifications খুলে Allow দিন।")}</li>
            <li>{L("Installed app: Android Settings, Apps, Tutorly, Notifications, On.", "ইনস্টল করা অ্যাপ: Android Settings, Apps, Tutorly, Notifications চালু করুন।")}</li>
            <li>{L("Come back here. This page updates by itself.", "এখানে ফিরে আসুন। পেজ নিজে থেকেই আপডেট হবে।")}</li>
          </ol>
        ) : null}
        {p.state === "unsupported" ? <p className="mt-1 text-muted">{L("Use Chrome on Android. On iPhone, add Tutorly to the Home Screen first.", "Android এ Chrome ব্যবহার করুন। iPhone এ আগে Home Screen এ যোগ করুন।")}</p> : null}
        {p.msg ? <p role="alert" className="mt-1 text-bad">{p.msg}</p> : null}
      </div>

      {p.state === "off" || p.state === "loading" ? (
        <>
          <Preview lang={lang} />
          <button type="button" className="btn btn-primary w-full sm:w-auto" onClick={p.enable} disabled={p.busy || p.state === "loading"}><BellRing size={16} aria-hidden /> {p.busy ? L("Turning on…", "চালু হচ্ছে…") : L("Turn on notifications", "নোটিফিকেশন চালু করুন")}</button>
        </>
      ) : null}

      {/* Preferences (saved for the account, shared by all devices) */}
      <div className="space-y-4">
        <ul className="divide-y divide-line rounded-xl border border-line">
          <li><Switch checked={v.enabled} onChange={(x) => change({ enabled: x })} label={L("Phone alerts", "ফোনে অ্যালার্ট")} hint={L("Master switch. Notifications are still saved inside Tutorly.", "মূল সুইচ। নোটিফিকেশন Tutorly তে জমা থাকবেই।")} /></li>
        </ul>

        <fieldset disabled={!v.enabled} className="space-y-4 disabled:opacity-50">
          <div>
            <legend className="mb-2 text-sm font-medium">{L("Tell me about", "যা জানাবে")}</legend>
            <ul className="divide-y divide-line rounded-xl border border-line">
              {kinds.map((k) => (
                <li key={k}><Switch checked={!v.muted.includes(k)} onChange={() => toggleKind(k)} label={KIND_LABELS[k].label[lang]} hint={KIND_LABELS[k].hint[lang]} /></li>
              ))}
            </ul>
            <p className="hint mt-2">{L("Muted types still show inside the app. They just do not alert your phone.", "বন্ধ করা ধরন অ্যাপের ভেতরে দেখা যাবে, শুধু ফোনে অ্যালার্ট আসবে না।")}</p>
          </div>

          <div>
            <legend className="mb-2 text-sm font-medium">{L("How it alerts", "কীভাবে জানাবে")}</legend>
            <ul className="divide-y divide-line rounded-xl border border-line">
              <li><Switch checked={v.sound} onChange={(x) => change({ sound: x })} label={L("Sound", "শব্দ")} hint={L("Turning sound off also turns vibration off (a browser limit).", "শব্দ বন্ধ করলে ভাইব্রেশনও বন্ধ হবে (ব্রাউজারের সীমা)।")} /></li>
              <li><Switch checked={v.vibrate} onChange={(x) => change({ vibrate: x })} label={L("Vibration", "ভাইব্রেশন")} disabled={!v.sound} /></li>
              <li className="flex items-center gap-3 px-3 py-3">
                <label htmlFor="prio" className="min-w-0 flex-1 text-sm font-medium">{L("Alert me for", "অ্যালার্ট আসবে")}<span className="block text-xs font-normal text-muted">{L("Urgent means reminders about to start.", "Urgent মানে শুরু হতে যাওয়া রিমাইন্ডার।")}</span></label>
                <select id="prio" className="input !w-auto" value={v.min_priority} onChange={(e) => change({ min_priority: e.target.value as PushPrefsInput["min_priority"] })}>
                  <option value="low">{L("Everything", "সব")}</option><option value="normal">{L("Normal and urgent", "সাধারণ ও জরুরি")}</option><option value="urgent">{L("Urgent only", "শুধু জরুরি")}</option>
                </select>
              </li>
            </ul>
          </div>

          <div>
            <legend className="mb-2 text-sm font-medium">{L("Quiet hours", "শান্ত সময়")}</legend>
            <div className="rounded-xl border border-line">
              <Switch checked={v.quiet_enabled} onChange={(x) => change({ quiet_enabled: x })} label={L("Silence alerts at night", "রাতে শব্দ ছাড়া জানাবে")} hint={L("Alerts still arrive and are saved, just without sound or vibration.", "অ্যালার্ট আসবে ও জমা থাকবে, শুধু শব্দ-ভাইব্রেশন ছাড়া।")} />
              {v.quiet_enabled ? (
                <div className="grid grid-cols-2 gap-3 border-t border-line p-3">
                  <label className="text-sm">{L("From", "শুরু")}<input type="time" className="input mt-1" value={v.quiet_start} onChange={(e) => e.target.value && change({ quiet_start: e.target.value })} /></label>
                  <label className="text-sm">{L("Until", "শেষ")}<input type="time" className="input mt-1" value={v.quiet_end} onChange={(e) => e.target.value && change({ quiet_end: e.target.value })} /></label>
                  <label className="col-span-2 text-sm">{L("Time zone", "টাইম জোন")}
                    <select className="input mt-1" value={v.tz} onChange={(e) => change({ tz: e.target.value })}>{tzs.map((z) => <option key={z} value={z}>{z}</option>)}</select>
                  </label>
                </div>
              ) : null}
            </div>
          </div>

          {role === "student" ? (
            <div>
              <legend className="mb-2 text-sm font-medium">{L("Reminders", "রিমাইন্ডার")}</legend>
              <ul className="divide-y divide-line rounded-xl border border-line">
                <li><Switch checked={v.exam_remind_30m} onChange={(x) => change({ exam_remind_30m: x })} label={L("Exam: 30 minutes before", "পরীক্ষা: ৩০ মিনিট আগে")} /></li>
                <li><Switch checked={v.exam_remind_1d} onChange={(x) => change({ exam_remind_1d: x })} label={L("Exam: 1 day before", "পরীক্ষা: ১ দিন আগে")} /></li>
                <li><Switch checked={v.hw_remind_24h} onChange={(x) => change({ hw_remind_24h: x })} label={L("Homework: 24 hours before the deadline", "হোমওয়ার্ক: জমার ২৪ ঘণ্টা আগে")} /></li>
                <li><Switch checked={v.hw_remind_1h} onChange={(x) => change({ hw_remind_1h: x })} label={L("Homework: 1 hour before the deadline", "হোমওয়ার্ক: জমার ১ ঘণ্টা আগে")} /></li>
              </ul>
              <p className="hint mt-2">{L("Only for exams and homework meant for you, and not after you have finished them.", "শুধু আপনার জন্য নির্ধারিত পরীক্ষা/হোমওয়ার্ক, শেষ করার পরে নয়।")}</p>
            </div>
          ) : null}
        </fieldset>
        <p className="text-xs text-muted" role="status" aria-live="polite">{saved === "saving" ? L("Saving…", "সেভ হচ্ছে…") : saved === "saved" ? <span className="inline-flex items-center gap-1"><Check size={12} aria-hidden /> {L("Saved", "সেভ হয়েছে")}</span> : saved === "error" ? <span className="text-bad">{L("Could not save. Try again.", "সেভ হয়নি। আবার চেষ্টা করুন।")}</span> : ""}</p>
      </div>

      {on ? (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn" onClick={test}><Send size={16} aria-hidden /> {L("Send a test", "টেস্ট পাঠান")}</button>
          <button type="button" className="btn btn-ghost" onClick={p.disable} disabled={p.busy}><BellOff size={16} aria-hidden /> {L("Turn off on this device", "এই ডিভাইসে বন্ধ করুন")}</button>
          {testMsg ? <p className="w-full text-sm text-muted" role="status">{testMsg}</p> : null}
        </div>
      ) : null}
      {on ? <Preview lang={lang} /> : null}

      {/* Devices */}
      <div>
        <h3 className="mb-2 text-sm font-medium">{L("Your devices", "আপনার ডিভাইস")}</h3>
        {list.length === 0 ? <p className="hint">{L("No device has notifications on yet.", "এখনও কোনো ডিভাইসে চালু নেই।")}</p> : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {list.map((d) => (
              <li key={d.id} className="flex items-center gap-3 px-3 py-3">
                <Smartphone size={18} className="shrink-0 text-muted" aria-hidden />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="truncate font-medium">{deviceName(d.user_agent)}{d.endpoint === p.endpoint ? <span className="ml-2 rounded bg-brand/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-brand">{L("This device", "এই ডিভাইস")}</span> : null}</p>
                  <p className="text-xs text-muted">{L("Added", "যোগ হয়েছে")} {new Date(d.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</p>
                </div>
                <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={L("Remove device", "ডিভাইস সরান")} onClick={() => dropDevice(d)}><Trash2 size={16} aria-hidden /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/** A dismissible nudge on the home page. Shown only when push is off and the browser has not blocked it. Never asks for permission by itself. */
export function PushPrompt() {
  const p = usePush();
  const [hidden, setHidden] = useState(true);
  useEffect(() => { try { setHidden(localStorage.getItem("tutorly.push.dismissed") === "1"); } catch { setHidden(false); } }, []);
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
