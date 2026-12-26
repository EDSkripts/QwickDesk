"use client";

import { useEffect, useRef } from "react";
import { t } from "@/lib/i18n";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { capPlugin, deviceKind, playNotifySound, showLocalNotification, unlockAudioOnInteraction } from "@/lib/client/notify";

type Item = { id: string; title: string; body: string | null; link: string | null };

/**
 * Meldet neue Benachrichtigungen auf diesem Gerät: Ton (abschaltbar), Hinweis im Dashboard und – wenn das
 * Fenster im Hintergrund ist – eine Systembenachrichtigung (Desktop-App, Android-App, Browser ohne Push-Abo).
 * Auslöser: Echtzeit-Signal (`nexora:version` aus LiveRefresh) und ein 30-Sekunden-Takt, der auch im
 * Hintergrund läuft. Der Zeitstempel kommt vom Server (keine Abhängigkeit von der Geräte-Uhr).
 */
export function NotificationAlerts({ pollMs = 30_000 }: { pollMs?: number }) {
  const router = useRouter();
  const cursor = useRef<string | null>(null);
  const busy = useRef(false);
  const seen = useRef(new Set<string>());

  useEffect(() => {
    unlockAudioOnInteraction();
    let disposed = false;

    const open = (link: string) => router.push(link);

    const check = async () => {
      if (busy.current || disposed || !navigator.onLine) return;
      busy.current = true;
      try {
        const q = cursor.current ? `?after=${encodeURIComponent(cursor.current)}` : "";
        const res = await fetch(`/api/notifications/recent${q}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { items: Item[]; unread: number; now: string };
        const first = cursor.current === null;
        cursor.current = data.now;
        window.nexoraApp?.setBadge?.(data.unread);
        if (first) return; // Start: nur Zeitpunkt merken, alte Einträge nicht erneut melden
        const fresh = data.items.filter((n) => !seen.current.has(n.id));
        if (!fresh.length) return;
        fresh.forEach((n) => seen.current.add(n.id));
        void playNotifySound();
        // Fenster versteckt, minimiert oder ein anderes Programm ist aktiv → Systemmitteilung statt Hinweis
        const desktopActive = window.nexoraApp?.isActive?.();
        const hidden = desktopActive !== undefined ? !desktopActive : document.visibilityState !== "visible" || !document.hasFocus();
        for (const n of fresh.slice(-3)) {
          if (hidden) void showLocalNotification(n, open);
          else toast(n.title, { description: n.body ?? undefined, action: n.link ? { label: t("Öffnen"), onClick: () => open(n.link!) } : undefined });
        }
        if (!hidden) router.refresh();
      } catch {
        /* offline – nächster Versuch */
      } finally {
        busy.current = false;
      }
    };

    void check();
    const id = setInterval(check, pollMs);
    window.addEventListener("nexora:version", check);
    document.addEventListener("visibilitychange", check);

    // Android-/iOS-App: Antippen einer lokalen oder Push-Benachrichtigung öffnet den Link
    const subs: Promise<unknown>[] = [];
    if (deviceKind() === "android-app" || deviceKind() === "ios-app") {
      const ln = capPlugin("LocalNotifications");
      const pn = capPlugin("PushNotifications");
      void ln?.createChannel?.({ id: "nexora", name: t("Benachrichtigungen"), importance: 5, vibration: true }).catch(() => undefined);
      const add = ln?.addListener?.("localNotificationActionPerformed", ((e: { notification: { extra?: { link?: string } } }) => open(e.notification.extra?.link ?? "/notifications")) as never);
      const addPush = pn?.addListener?.("pushNotificationActionPerformed", ((e: { notification: { data?: { link?: string } } }) => open(e.notification.data?.link ?? "/notifications")) as never);
      // Push bei geöffneter App: Ton + Hinweis (Android zeigt im Vordergrund sonst nichts an)
      const addRecv = pn?.addListener?.("pushNotificationReceived", (() => void check()) as never);
      for (const p of [add, addPush, addRecv]) if (p) subs.push(p);
    }

    return () => {
      disposed = true;
      clearInterval(id);
      window.removeEventListener("nexora:version", check);
      document.removeEventListener("visibilitychange", check);
      subs.forEach((p) => p.then((h) => (h as { remove?: () => void })?.remove?.()).catch(() => undefined));
    };
  }, [router, pollMs]);

  return null;
}
