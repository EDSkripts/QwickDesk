"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { t as tt } from "@/lib/i18n";
import { toast } from "sonner";
import { BellRing, Pin, Play, Power, Send, Trash2, Upload, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  NOTIFY_TONES, clearCustomTone, currentWebPush, customToneName, deviceKind, disablePush, enablePush, hasFcm, notifyTone, notifyVolume, playNotifySound,
  sendTestPush, setCustomTone, setNotifyTone, setNotifyVolume, setSoundEnabled, soundEnabled, type DeviceKind,
} from "@/lib/client/notify";
import { NativeSelect } from "@/components/common/form";

const noop = () => () => {};

const LABEL: Record<DeviceKind, string> = {
  get "desktop-app"() { return tt("Desktop-App"); },
  get "android-app"() { return tt("Android-App"); },
  "ios-app": "iOS-App",
  "ios-browser": "iPhone/iPad (Safari)",
  "ios-pwa": "iPhone/iPad (Home-Bildschirm)",
  browser: "Browser",
  get pwa() { return tt("installierte Web-App"); },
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
    "desktop-app": tt("Windows-/macOS-Mitteilungen, solange die App läuft (auch minimiert im Infobereich)."),
    "android-app": hasFcm() ? tt("Push auch bei geschlossener App.") : tt("Mitteilungen, solange die App geöffnet oder im Hintergrund aktiv ist."),
    "ios-app": tt("Mitteilungen der iOS-App."),
    "ios-browser": tt("Für Push auf dem iPhone/iPad zuerst „Zum Home-Bildschirm“ hinzufügen und die App von dort öffnen."),
    "ios-pwa": tt("Push auch bei geschlossener App (ab iOS 16.4)."),
    browser: tt("Push auch bei geschlossenem Tab, solange der Browser läuft."),
    pwa: tt("Push auch bei geschlossener App."),
  };

  return (
    <section className="nx-card mb-5 grid gap-5 p-5 md:grid-cols-[1fr_auto] md:items-center">
      <div>
        <h2 className="text-[15px] font-medium">{tt("Auf diesem Gerät ·")} {LABEL[kind]}</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">{tt("Einstellungen gelten nur für dieses Gerät.")} {pushHint[kind]}</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <label className="flex items-center gap-2.5 text-sm">
          <Volume2 className="size-4 text-muted-foreground" />
          {tt("Ton")}
          <Switch
            checked={sound}
            onCheckedChange={(v) => {
              setSound(v);
              setSoundEnabled(v);
              if (v) void playNotifySound(true);
            }}
            aria-label={tt("Ton bei Benachrichtigungen")}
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
                toast.error(e instanceof Error ? e.message : tt("Push konnte nicht aktiviert werden."));
                if ("Notification" in window && Notification.permission === "denied") setPush("denied");
              } finally {
                setBusy(false);
              }
            }}
            aria-label={tt("Push-Benachrichtigungen")}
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
              toast.success(r.devices ? tt("Test an {0} von {1} Gerät(en) gesendet", r.sent, r.devices) : tt("Ton abgespielt – noch kein Gerät für Push angemeldet"));
            } catch (e) {
              toast.error(e instanceof Error ? e.message : tt("Test fehlgeschlagen"));
            }
          }}
        >
          <Send /> Test
        </Button>
      </div>
      {sound && <ToneSettings />}
      {kind === "desktop-app" && <DesktopAppSettings />}
      {push === "denied" && (
        <p className="text-xs text-warning md:col-span-2">
          {tt("Benachrichtigungen sind für diese Seite blockiert. Bitte in den Browser- bzw. Systemeinstellungen wieder erlauben.")}
        </p>
      )}
    </section>
  );
}

/** Ton auswählen, Lautstärke, eigene Datei – gespeichert auf diesem Gerät */
function ToneSettings() {
  // Wird nur im Browser gerendert (Elternteil wartet auf deviceKind), daher direkt aus localStorage lesen
  const [tone, setTone] = useState(notifyTone);
  const [volume, setVolume] = useState(notifyVolume);
  const [custom, setCustom] = useState<string | null>(customToneName);

  return (
    <div className="grid gap-4 border-t border-white/[0.06] pt-4 sm:grid-cols-[minmax(0,240px)_minmax(0,1fr)_auto] sm:items-end md:col-span-2">
      <label className="block">
        <span className="mv-label mb-2 block">{tt("Benachrichtigungston")}</span>
        <NativeSelect
          value={tone}
          onChange={(e) => {
            const t = e.target.value;
            if (t === "custom" && !custom) {
              document.getElementById("nx-tone-file")?.click();
              return;
            }
            setTone(t);
            setNotifyTone(t);
            void playNotifySound(true, t);
          }}
          aria-label={tt("Benachrichtigungston")}
        >
          {NOTIFY_TONES.map((t) => (
            <option key={t.id} value={t.id}>{t.id === "custom" ? (custom ? tt("Eigene Datei: {0}", custom) : tt("Eigene Datei hochladen …")) : t.label}</option>
          ))}
        </NativeSelect>
      </label>
      <label className="block">
        <span className="mv-label mb-2 block">{tt("Lautstärke ·")} {volume}%</span>
        <input
          type="range" min={0} max={100} step={5} value={volume}
          onChange={(e) => { const v = Number(e.target.value); setVolume(v); setNotifyVolume(v); }}
          onPointerUp={() => void playNotifySound(true)}
          onKeyUp={() => void playNotifySound(true)}
          className="h-9 w-full accent-[var(--accent-from)]"
          aria-label={tt("Lautstärke des Benachrichtigungstons")}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => void playNotifySound(true)}><Play /> {tt("Anhören")}</Button>
        <Button variant="outline" size="sm" onClick={() => document.getElementById("nx-tone-file")?.click()}><Upload /> {tt("Eigener Ton")}</Button>
        {custom && (
          <Button variant="ghost" size="sm" aria-label={tt("Eigenen Ton entfernen")} onClick={() => { clearCustomTone(); setCustom(null); setTone(notifyTone()); toast.success(tt("Eigener Ton entfernt.")); }}>
            <Trash2 />
          </Button>
        )}
        <input
          id="nx-tone-file"
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              await setCustomTone(f);
              setCustom(customToneName());
              setTone("custom");
              void playNotifySound(true, "custom");
              toast.success(tt("Eigener Ton gespeichert."));
            } catch (err) {
              toast.error(err instanceof Error ? err.message : tt("Ton konnte nicht gespeichert werden."));
            }
          }}
        />
      </div>
    </div>
  );
}

/** Nur in der Desktop-App: Autostart und Anheften an Start/Taskleiste */
function DesktopAppSettings() {
  const [state, setState] = useState<{ supported: boolean; on: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void window.nexoraApp?.getAutostart?.().then((r) => setState(r ?? null));
  }, []);
  const hasApi = typeof window !== "undefined" && !!window.nexoraApp?.getAutostart;

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-white/[0.06] pt-4 md:col-span-2">
      <span className="mv-label">{tt("Desktop-App")}</span>
      {hasApi ? (
        <>
          <label className="flex items-center gap-2.5 text-sm">
            <Power className="size-4 text-muted-foreground" />
            {tt("Mit dem System starten (im Hintergrund)")}
            <Switch
              checked={!!state?.on}
              disabled={busy || !state?.supported}
              onCheckedChange={async (v) => {
                setBusy(true);
                const r = await window.nexoraApp?.setAutostart?.(v);
                setState(r ?? null);
                setBusy(false);
                if (r) toast.success(r.on ? tt("Startet ab jetzt automatisch mit dem System.") : tt("Autostart ausgeschaltet."));
              }}
              aria-label={tt("Desktop-App mit dem System starten")}
            />
          </label>
          <Button variant="outline" size="sm" onClick={() => window.nexoraApp?.showPinHelp?.()}><Pin /> {tt("An Start / Taskleiste anheften")}</Button>
          {state && !state.supported && <span className="text-xs text-muted-foreground">{tt("Nur in der installierten App verfügbar.")}</span>}
        </>
      ) : (
        <span className="text-xs text-muted-foreground">{tt("Autostart und Anheften gibt es ab Version 1.2.0 der Desktop-App – bitte unter „Apps & Downloads“ aktualisieren.")}</span>
      )}
    </div>
  );
}
