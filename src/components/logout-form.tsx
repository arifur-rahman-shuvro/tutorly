"use client";

import { useRef, type ReactNode } from "react";
import { removePushSubscription } from "@/app/push-actions";

/** Logging out removes THIS device's push subscription first, so the next person on this phone never gets your alerts. */
export function LogoutForm({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLFormElement>(null);
  const busy = useRef(false);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    if (busy.current) return;
    e.preventDefault();
    busy.current = true;
    const cleanup = (async () => {
      try {
        const reg = await navigator.serviceWorker?.getRegistration("/sw.js");
        const sub = await reg?.pushManager.getSubscription();
        if (sub) { await removePushSubscription(sub.endpoint); await sub.unsubscribe(); }
      } catch { /* never block logging out */ }
    })();
    await Promise.race([cleanup, new Promise((r) => setTimeout(r, 2500))]);
    ref.current?.submit();
  }
  return <form ref={ref} action="/auth/signout" method="post" onSubmit={onSubmit}>{children}</form>;
}
