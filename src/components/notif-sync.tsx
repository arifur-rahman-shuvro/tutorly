"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Keeps read/unread in step with other devices: refreshes when the tab is shown again. No polling. */
export function NotifSync() {
  const router = useRouter();
  useEffect(() => {
    let last = Date.now();
    const go = () => { if (document.visibilityState === "visible" && Date.now() - last > 3000) { last = Date.now(); router.refresh(); } };
    document.addEventListener("visibilitychange", go);
    window.addEventListener("online", go);
    window.addEventListener("focus", go);
    return () => { document.removeEventListener("visibilitychange", go); window.removeEventListener("online", go); window.removeEventListener("focus", go); };
  }, [router]);
  return null;
}
