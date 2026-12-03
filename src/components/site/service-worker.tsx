"use client";

import { useEffect } from "react";

/** Registers /sw.js in production builds (offline use and installability). */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Not critical: the site works the same without it.
    });
  }, []);
  return null;
}
