"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Echtzeit-Synchronisierung: Hört auf /api/live (Server-Sent Events). Ändern sich Daten – im Web,
 * in einer App oder über den Discord-Bot – werden die Server-Daten der aktuellen Seite neu geladen.
 * Fällt SSE aus (z. B. puffernder Proxy), wird kurz gepollt; zusätzlich gibt es einen langsamen
 * Sicherheits-Takt und ein Neuladen beim Zurückkehren in den Tab bzw. nach Verbindungsabbruch.
 */
export function LiveRefresh({ intervalMs = 60_000, pollMs = 5_000, realtime = false }: {
  intervalMs?: number;
  pollMs?: number;
  /** nur einmal pro Seite (im App-Layout) aktivieren – öffnet die SSE-Verbindung */
  realtime?: boolean;
}) {
  const router = useRouter();
  const versionRef = useRef<string | null>(null);
  const lastRefresh = useRef(0);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let disposed = false;
    let es: EventSource | null = null;
    let poll: ReturnType<typeof setInterval> | null = null;
    let sseErrors = 0;

    // höchstens ein Neuladen pro Sekunde, gebündelt
    const refresh = () => {
      if (pending.current) return;
      const wait = Math.max(0, 1_000 - (Date.now() - lastRefresh.current));
      pending.current = setTimeout(() => {
        pending.current = null;
        lastRefresh.current = Date.now();
        if (document.visibilityState === "visible") router.refresh();
      }, wait);
    };

    const onVersion = (v: string) => {
      if (versionRef.current !== null && versionRef.current !== v) {
        refresh();
        // Signal für Benachrichtigungs-Ton/-Anzeige (läuft auch, wenn das Fenster im Hintergrund ist)
        window.dispatchEvent(new Event("nexora:version"));
      }
      versionRef.current = v;
    };

    const startPolling = () => {
      if (poll) return;
      poll = setInterval(async () => {
        if (document.visibilityState !== "visible" || !navigator.onLine) return;
        try {
          const res = await fetch("/api/live?once=1", { cache: "no-store" });
          if (res.ok) onVersion(((await res.json()) as { version: string }).version);
        } catch {
          /* offline – nächster Versuch */
        }
      }, pollMs);
    };

    const connect = () => {
      if (disposed || typeof EventSource === "undefined") return startPolling();
      es = new EventSource("/api/live");
      es.addEventListener("version", (e) => {
        sseErrors = 0;
        onVersion((e as MessageEvent<string>).data);
      });
      es.onerror = () => {
        sseErrors++;
        // EventSource verbindet sich selbst neu; bei dauerhaften Fehlern auf Polling wechseln
        if (sseErrors >= 3) {
          es?.close();
          es = null;
          startPolling();
        }
      };
    };
    if (realtime) connect();

    const tick = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const id = setInterval(tick, intervalMs);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("online", tick);
    return () => {
      disposed = true;
      es?.close();
      if (poll) clearInterval(poll);
      if (pending.current) clearTimeout(pending.current);
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("online", tick);
    };
  }, [router, intervalMs, pollMs, realtime]);
  return null;
}
