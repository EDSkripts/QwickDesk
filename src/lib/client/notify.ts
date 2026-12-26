"use client";
import { t as tt } from "@/lib/i18n";

/**
 * Hilfsfunktionen für Benachrichtigungen auf dem Gerät: Ton, Umgebung (Browser/PWA, Desktop-App,
 * Android-/iOS-App) und Einstellungen (lokal pro Gerät gespeichert).
 */

type CapPlugin = Record<string, (...args: unknown[]) => Promise<unknown>> & {
  addListener?: (event: string, cb: (data: never) => void) => Promise<unknown>;
};
type CapacitorGlobal = { isNativePlatform?: () => boolean; getPlatform?: () => string; isPluginAvailable?: (n: string) => boolean; Plugins?: Record<string, CapPlugin> };
declare global {
  interface Window {
    Capacitor?: CapacitorGlobal;
    nexoraApp?: {
      platform: "desktop"; os: string; focus?: () => void; isActive?: () => boolean; setBadge?: (n: number) => void;
      getAutostart?: () => Promise<{ supported: boolean; on: boolean } | null>;
      setAutostart?: (on: boolean) => Promise<{ supported: boolean; on: boolean } | null>;
      showPinHelp?: () => void;
    };
    webkitAudioContext?: typeof AudioContext;
  }
}

export type DeviceKind = "desktop-app" | "android-app" | "ios-app" | "ios-browser" | "ios-pwa" | "browser" | "pwa";

export function deviceKind(): DeviceKind {
  if (window.nexoraApp?.platform === "desktop") return "desktop-app";
  const cap = window.Capacitor;
  if (cap?.isNativePlatform?.()) return cap.getPlatform?.() === "ios" ? "ios-app" : "android-app";
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (ios) return standalone ? "ios-pwa" : "ios-browser";
  return standalone ? "pwa" : "browser";
}

/** Native Android-App mit eingebundenem Firebase (siehe capacitor.config.ts → User-Agent „NexoraFCM“) */
export const hasFcm = () => /NexoraFCM/.test(navigator.userAgent) && !!window.Capacitor?.isPluginAvailable?.("PushNotifications");
export const capPlugin = (name: string) => (window.Capacitor?.isPluginAvailable?.(name) ? window.Capacitor.Plugins?.[name] : undefined);

// ───────────── Einstellungen (pro Gerät) ─────────────
const SOUND_KEY = "nx-notify-sound";
export const soundEnabled = () => localStorage.getItem(SOUND_KEY) !== "off";
export const setSoundEnabled = (on: boolean) => localStorage.setItem(SOUND_KEY, on ? "on" : "off");

// ───────────── Ton ─────────────
let ctx: AudioContext | null = null;

function audio() {
  const Ctor = window.AudioContext ?? window.webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  return ctx;
}

/** Browser erlauben Ton erst nach einer Nutzeraktion – beim ersten Tippen/Klicken freischalten. */
export function unlockAudioOnInteraction() {
  const unlock = () => {
    const a = audio();
    if (a?.state === "suspended") void a.resume();
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock, { once: true });
  window.addEventListener("keydown", unlock, { once: true });
}

// ───────────── Töne (per Web Audio erzeugt, keine Dateien nötig) ─────────────
type Note = { f: number; t: number; d: number; type?: OscillatorType; v?: number };
const SYNTH: Record<string, { label: string; notes: Note[] }> = {
  gong: { get label() { return tt("Gong (Standard)"); }, notes: [{ f: 880, t: 0, d: 0.55 }, { f: 1318.5, t: 0.14, d: 0.55 }] },
  ping: { label: "Ping", notes: [{ f: 1760, t: 0, d: 0.35 }] },
  glocke: { get label() { return tt("Glocke"); }, notes: [{ f: 1046.5, t: 0, d: 1.1 }, { f: 2093, t: 0, d: 0.7, v: 0.35 }, { f: 3136, t: 0, d: 0.4, v: 0.15 }] },
  pop: { label: "Pop", notes: [{ f: 600, t: 0, d: 0.09, type: "triangle" }, { f: 900, t: 0.05, d: 0.08, type: "triangle", v: 0.7 }] },
  marimba: { label: "Marimba", notes: [{ f: 523.25, t: 0, d: 0.3, type: "triangle" }, { f: 659.25, t: 0.1, d: 0.3, type: "triangle" }, { f: 783.99, t: 0.2, d: 0.45, type: "triangle" }] },
  akkord: { get label() { return tt("Akkord"); }, notes: [{ f: 523.25, t: 0, d: 0.9, v: 0.6 }, { f: 659.25, t: 0.03, d: 0.9, v: 0.5 }, { f: 783.99, t: 0.06, d: 0.9, v: 0.5 }, { f: 1046.5, t: 0.09, d: 0.9, v: 0.4 }] },
  klopfen: { get label() { return tt("Klopfen"); }, notes: [{ f: 180, t: 0, d: 0.07, type: "square", v: 0.5 }, { f: 180, t: 0.16, d: 0.07, type: "square", v: 0.5 }] },
  digital: { label: "Digital", notes: [{ f: 1200, t: 0, d: 0.08, type: "square", v: 0.35 }, { f: 1600, t: 0.1, d: 0.08, type: "square", v: 0.35 }, { f: 2000, t: 0.2, d: 0.12, type: "square", v: 0.35 }] },
};
export const NOTIFY_TONES = [...Object.entries(SYNTH).map(([id, t]) => ({ id, get label() { return t.label; } })), { id: "custom", get label() { return tt("Eigene Datei"); } }];

const TONE_KEY = "nx-notify-tone";
const VOLUME_KEY = "nx-notify-volume";
const CUSTOM_KEY = "nx-notify-custom";
const CUSTOM_NAME_KEY = "nx-notify-custom-name";
/** Max. Größe einer eigenen Tondatei (wird im Browser dieses Geräts gespeichert) */
export const CUSTOM_TONE_MAX = 400_000;

export const notifyTone = () => {
  const t = localStorage.getItem(TONE_KEY) ?? "gong";
  return t === "custom" ? (localStorage.getItem(CUSTOM_KEY) ? "custom" : "gong") : SYNTH[t] ? t : "gong";
};
export const setNotifyTone = (id: string) => localStorage.setItem(TONE_KEY, id);
export const notifyVolume = () => {
  const v = Number(localStorage.getItem(VOLUME_KEY) ?? "70");
  return Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 70;
};
export const setNotifyVolume = (v: number) => localStorage.setItem(VOLUME_KEY, String(Math.round(Math.max(0, Math.min(100, v)))));
export const customToneName = () => localStorage.getItem(CUSTOM_NAME_KEY);

/** Eigene Tondatei (MP3, WAV, OGG …) einlesen und auf diesem Gerät speichern */
export async function setCustomTone(file: File) {
  if (!file.type.startsWith("audio/")) throw new Error(tt("Bitte eine Audiodatei wählen (z. B. MP3 oder WAV)."));
  if (file.size > CUSTOM_TONE_MAX) throw new Error(tt("Die Datei ist zu groß (max. {0} KB). Kurze Töne bis ca. 3 Sekunden eignen sich am besten.", Math.round(CUSTOM_TONE_MAX / 1000)));
  const url = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(new Error(tt("Datei konnte nicht gelesen werden.")));
    r.readAsDataURL(file);
  });
  try {
    localStorage.setItem(CUSTOM_KEY, url);
    localStorage.setItem(CUSTOM_NAME_KEY, file.name.slice(0, 80));
  } catch {
    throw new Error(tt("Auf diesem Gerät ist nicht genug Speicher für die Datei frei."));
  }
  setNotifyTone("custom");
}
export function clearCustomTone() {
  localStorage.removeItem(CUSTOM_KEY);
  localStorage.removeItem(CUSTOM_NAME_KEY);
  if (localStorage.getItem(TONE_KEY) === "custom") setNotifyTone("gong");
}

/** Benachrichtigungston abspielen (gewählter Ton + Lautstärke dieses Geräts). */
export async function playNotifySound(force = false, toneOverride?: string) {
  if (!force && !soundEnabled()) return;
  const tone = toneOverride ?? notifyTone();
  const vol = notifyVolume() / 100;
  if (vol <= 0) return;
  if (tone === "custom") {
    const src = localStorage.getItem(CUSTOM_KEY);
    if (src) {
      const el = new Audio(src);
      el.volume = Math.min(1, vol);
      await el.play().catch(() => undefined);
      return;
    }
  }
  const a = audio();
  if (!a) return;
  if (a.state === "suspended") await a.resume().catch(() => undefined);
  const now = a.currentTime;
  const master = a.createGain();
  master.gain.value = 0.32 * vol;
  master.connect(a.destination);
  for (const n of (SYNTH[tone] ?? SYNTH.gong).notes) {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = n.type ?? "sine";
    o.frequency.value = n.f;
    g.gain.setValueAtTime(0.0001, now + n.t);
    g.gain.exponentialRampToValueAtTime(n.v ?? 1, now + n.t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d);
    o.connect(g).connect(master);
    o.start(now + n.t);
    o.stop(now + n.t + n.d + 0.05);
  }
}

// ───────────── Web-Push ─────────────
function b64ToBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export const webPushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export async function currentWebPush() {
  if (!webPushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

async function api(method: string, body?: unknown) {
  const res = await fetch("/api/push", { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? tt("Fehler {0}", res.status));
  return data as Record<string, unknown>;
}

/** Aktiviert Push auf diesem Gerät (Browser/PWA/iPhone: Web-Push · Android-App: FCM). */
export async function enablePush(): Promise<string> {
  const kind = deviceKind();
  if (kind === "android-app") {
    const ln = capPlugin("LocalNotifications");
    await ln?.requestPermissions?.();
    if (!hasFcm()) return tt("Benachrichtigungen erlaubt. Push bei geschlossener App ist in dieser App-Version noch nicht eingerichtet.");
    const pn = capPlugin("PushNotifications")!;
    const perm = (await pn.requestPermissions()) as { receive?: string };
    if (perm.receive !== "granted") throw new Error(tt("Benachrichtigungen wurden nicht erlaubt."));
    const token = await new Promise<string>((resolve, reject) => {
      void pn.addListener?.("registration", ((t: { value: string }) => resolve(t.value)) as never);
      void pn.addListener?.("registrationError", (() => reject(new Error(tt("Registrierung fehlgeschlagen")))) as never);
      void pn.register();
      setTimeout(() => reject(new Error(tt("Zeitüberschreitung bei der Registrierung"))), 15_000);
    });
    await api("POST", { kind: "FCM", token });
    return tt("Push ist auf diesem Gerät aktiv.");
  }
  if (kind === "desktop-app") {
    const p = await Notification.requestPermission();
    if (p !== "granted") throw new Error(tt("Benachrichtigungen wurden nicht erlaubt."));
    return tt("Benachrichtigungen aktiv. Die Desktop-App läuft dafür im Infobereich weiter.");
  }
  if (kind === "ios-browser") throw new Error(tt("Auf dem iPhone/iPad zuerst „Zum Home-Bildschirm“ hinzufügen und die App von dort öffnen."));
  if (!webPushSupported()) throw new Error(tt("Dieser Browser unterstützt keine Push-Benachrichtigungen."));
  const p = await Notification.requestPermission();
  if (p !== "granted") throw new Error(tt("Benachrichtigungen wurden im Browser nicht erlaubt."));
  const { publicKey } = (await api("GET")) as { publicKey: string };
  const reg = (await navigator.serviceWorker.getRegistration("/")) ?? (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) }));
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await api("POST", { kind: "WEB", endpoint: json.endpoint, keys: json.keys });
  return tt("Push ist auf diesem Gerät aktiv.");
}

export async function disablePush() {
  const sub = await currentWebPush();
  if (sub) {
    await api("DELETE", { endpoint: sub.endpoint }).catch(() => undefined);
    await sub.unsubscribe();
  }
}

export async function sendTestPush() {
  return (await api("PUT")) as { devices: number; sent: number };
}

// ───────────── Systembenachrichtigung (App offen, aber im Hintergrund) ─────────────
let localId = 1;
export async function showLocalNotification(n: { title: string; body?: string | null; link?: string | null }, onOpen: (link: string) => void) {
  const link = n.link || "/notifications";
  const kind = deviceKind();
  if (kind === "android-app" || kind === "ios-app") {
    const ln = capPlugin("LocalNotifications");
    await ln?.schedule?.({ notifications: [{ id: localId++, title: n.title, body: n.body ?? "", extra: { link }, channelId: "nexora" }] }).catch(() => undefined);
    return;
  }
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  // Browser/PWA mit Web-Push-Abo: der Service Worker zeigt die Push-Nachricht → keine doppelte Anzeige
  if (kind !== "desktop-app" && (await currentWebPush())) return;
  const note = new Notification(n.title, { body: n.body ?? "", icon: "/app/icon-192.png", silent: true });
  note.onclick = () => {
    window.nexoraApp?.focus?.();
    window.focus();
    onOpen(link);
    note.close();
  };
}
