"use client";

import { useOffline } from "next/offline";
import { t } from "@/lib/i18n";
import { WifiOff } from "lucide-react";

/**
 * Zeigt an, dass keine Verbindung besteht. Laufende Aktionen (Speichern, Senden, Navigieren) bleiben
 * dank `experimental.useOffline` in der Warteschlange und werden automatisch gesendet, sobald das
 * Netz zurück ist – danach lädt die Echtzeit-Synchronisierung die aktuellen Daten nach.
 */
export function OfflineBanner() {
  const offline = useOffline();
  if (!offline) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-2.5 rounded-full border border-warning/40 bg-card/95 px-4 py-2 text-sm shadow-lg backdrop-blur"
    >
      <WifiOff className="size-4 shrink-0 text-warning" />
      <span>{t("Offline – Änderungen werden gesendet, sobald die Verbindung zurück ist.")}</span>
    </div>
  );
}
