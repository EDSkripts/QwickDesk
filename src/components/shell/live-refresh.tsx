"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Aktualisiert Server-Daten periodisch, solange der Tab sichtbar ist (z. B. Ticket-Sync aus Discord). */
export function LiveRefresh({ intervalMs = 15_000 }: { intervalMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const id = setInterval(tick, intervalMs);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [router, intervalMs]);
  return null;
}
