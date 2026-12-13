"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { BellRing, Send, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  currentWebPush, deviceKind, disablePush, enablePush, hasFcm, playNotifySound, sendTestPush, setSoundEnabled, soundEnabled, type DeviceKind,
} from "@/lib/client/notify";

const noop = () => () => {};

const LABEL: Record<DeviceKind, string> = {
  "desktop-app": "Desktop-App",
  "android-app": "Android-App",
  "ios-app": "iOS-App",
  "ios-browser": "iPhone/iPad (Safari)",
  "ios-pwa": "iPhone/iPad (Home-Bildschirm)",
  browser: "Browser",
  pwa: "installierte Web-App",
};

/** Benachrichtigungs-Einstellungen für DIESES Gerät (Ton, Push) – lokal bzw. als Push-Abo gespeichert. */
export function DeviceNotificationSettings() {
  const kind = useSyncExternalStore(noop, deviceKind, () => null);
  const [sound, setSound] = useState(true);
  const [push, setPush] = useState<"on" | "off" | "denied">("off");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Gerätezustand erst im Browser lesbar (localStorage, Notification-Recht, Push-Abo)
    const sync = async () => {
      setSound(soundEnabled());
      const perm = "Notification" in window ? Notification.permission : "default";
      if (perm === "denied") return setPush("denied");
      const k = deviceKind();
      if (k === "desktop-app") return setPush(perm === "granted" ? "on" : "off");
      if (k === "android-app" || k === "ios-app") return setPush(localStorage.getItem("nx-push") === "on" ? "on" : "off");
      setPush((await currentWebPush()) ? "on" : "off");
    };
    void sync();
  }, []);

  if (!kind) return <div className="nx-card mb-5 h-[148px]" />;

  const pushHint: Record<DeviceKind, string> = {
    "desktop-app": "Windows-/macOS-Mitteilungen, solange die App läuft (auch minimiert im Infobereich).",
    "android-app": hasFcm() ? "Push auch bei geschlossener App." : "Mitteilungen, solange die App geöffnet oder im Hintergrund aktiv ist.",
    "ios-app": "Mitteilungen der iOS-App.",
    "ios-browser": "Für Push auf dem iPhone/iPad zuerst „Zum Home-Bildschirm“ hinzufügen und die App von dort öffnen.",
    "ios-pwa": "Push auch bei geschlossener App (ab iOS 16.4).",
    browser: "Push auch bei geschlossenem Tab, solange der Browser läuft.",
    pwa: "Push auch bei geschlossener App.",
  };

  return (
    <section className="nx-card mb-5 grid gap-5 p-5 md:grid-cols-[1fr_auto] md:items-center">
      <div>
        <h2 className="text-[15px] font-medium">Auf diesem Gerät · {LABEL[kind]}</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">Einstellungen gelten nur für dieses Gerät. {pushHint[kind]}</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <label className="flex items-center gap-2.5 text-sm">
          <Volume2 className="size-4 text-muted-foreground" />
          Ton
          <Switch
            checked={sound}
            onCheckedChange={(v) => {
              setSound(v);
              setSoundEnabled(v);
              if (v) void playNotifySound(true);
            }}
            aria-label="Ton bei Benachrichtigungen"
          />
        </label>
        <label className="flex items-center gap-2.5 text-sm">
          <BellRing className="size-4 text-muted-foreground" />
          Push
          <Switch
            checked={push === "on"}
            disabled={busy || push === "denied" || kind === "ios-browser"}
            onCheckedChange={async (v) => {
              setBusy(true);
              try {
                if (v) {
                  toast.success(await enablePush());
                  localStorage.setItem("nx-push", "on");
                  setPush("on");
                } else {
                  await disablePush();
                  localStorage.setItem("nx-push", "off");
                  setPush("off");
                }
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Push konnte nicht aktiviert werden.");
                if ("Notification" in window && Notification.permission === "denied") setPush("denied");
              } finally {
                setBusy(false);
              }
            }}
            aria-label="Push-Benachrichtigungen"
          />
        </label>
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={async () => {
            void playNotifySound(true);
            try {
              const r = await sendTestPush();
              toast.success(r.devices ? `Test an ${r.sent} von ${r.devices} Gerät(en) gesendet` : "Ton abgespielt – noch kein Gerät für Push angemeldet");
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "Test fehlgeschlagen");
            }
          }}
        >
          <Send /> Test
        </Button>
      </div>
      {push === "denied" && (
        <p className="text-xs text-warning md:col-span-2">
          Benachrichtigungen sind für diese Seite blockiert. Bitte in den Browser- bzw. Systemeinstellungen wieder erlauben.
        </p>
      )}
    </section>
  );
}
