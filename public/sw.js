/* Tutorly service worker: push notifications only (no caching, so the app is never stale). */
const ICON = "/brand/pwa/icon-192-v2.png";
const BADGE = "/brand/pwa/badge-96-v2.png";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (_) { d = { title: "Tutorly", body: event.data ? event.data.text() : "" }; }
  const title = d.title || "Tutorly";
  const opts = {
    body: d.body || "",
    icon: ICON,
    badge: BADGE,
    tag: d.tag || undefined,
    renotify: !!d.tag,
    timestamp: d.at || Date.now(),
    vibrate: d.vibrate || [],
    silent: !!d.silent,
    requireInteraction: !!d.requireInteraction,
    actions: (d.actions || []).slice(0, 2),
    data: { url: d.url || "/", id: d.id || null },
  };
  if (d.image) opts.image = d.image; // ignored by browsers that do not support it
  const tasks = [self.registration.showNotification(title, opts)];
  if (typeof d.unread === "number" && "setAppBadge" in self.navigator) {
    tasks.push((d.unread > 0 ? self.navigator.setAppBadge(d.unread) : self.navigator.clearAppBadge()).catch(() => {}));
  }
  event.waitUntil(Promise.all(tasks));
});

function click(id) {
  if (!id || id === "test") return;
  fetch("/api/push/click", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => {});
}

async function markRead(id) {
  if (!id || id === "test") return;
  try {
    const r = await fetch("/api/push/read", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) });
    if (r.ok && "setAppBadge" in self.navigator) {
      const { unread } = await r.json();
      await (unread > 0 ? self.navigator.setAppBadge(unread) : self.navigator.clearAppBadge());
    }
  } catch (_) { /* offline: the notification stays unread in the app */ }
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { url, id } = event.notification.data || {};
  click(id);
  if (event.action === "read") { event.waitUntil(markRead(id)); return; }
  event.waitUntil((async () => {
    const target = new URL(url || "/", self.location.origin).href;
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = all.find((c) => c.url.startsWith(self.location.origin));
    markRead(id);
    if (open) { await open.focus(); if ("navigate" in open) { try { await open.navigate(target); } catch (_) { await self.clients.openWindow(target); } } }
    else await self.clients.openWindow(target);
  })());
});
