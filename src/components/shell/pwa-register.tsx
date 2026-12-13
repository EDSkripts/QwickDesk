"use client";

import { useEffect } from "react";

/** Registriert den Service Worker (Installierbarkeit + Offline-Seite). Im Dev-Modus deaktiviert. */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}
