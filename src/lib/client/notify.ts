"use client";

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
    nexoraApp?: { platform: "desktop"; os: string; focus?: () => void; isActive?: () => boolean; setBadge?: (n: number) => void };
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

/** Kurzer Zwei-Ton-Gong (ohne Audiodatei, per Web Audio erzeugt). */
export async function playNotifySound(force = false) {
  if (!force && !soundEnabled()) return;
  const a = audio();
  if (!a) return;
  if (a.state === "suspended") await a.resume().catch(() => undefined);
  const now = a.currentTime;
  const master = a.createGain();
  master.gain.value = 0.22;
  master.connect(a.destination);
  [
    { f: 880, t: 0 },
    { f: 1318.5, t: 0.14 },
  ].forEach(({ f, t }) => {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = "sine";
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, now + t);
    g.gain.exponentialRampToValueAtTime(1, now + t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.55);
    o.connect(g).connect(master);
    o.start(now + t);
    o.stop(now + t + 0.6);
  });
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
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Fehler ${res.status}`);
  return data as Record<string, unknown>;
}

/** Aktiviert Push auf diesem Gerät (Browser/PWA/iPhone: Web-Push · Android-App: FCM). */
export async function enablePush(): Promise<string> {
  const kind = deviceKind();
  if (kind === "android-app") {
    const ln = capPlugin("LocalNotifications");
    await ln?.requestPermissions?.();
    if (!hasFcm()) return "Benachrichtigungen erlaubt. Push bei geschlossener App ist in dieser App-Version noch nicht eingerichtet.";
    const pn = capPlugin("PushNotifications")!;
    const perm = (await pn.requestPermissions()) as { receive?: string };
    if (perm.receive !== "granted") throw new Error("Benachrichtigungen wurden nicht erlaubt.");
    const token = await new Promise<string>((resolve, reject) => {
      void pn.addListener?.("registration", ((t: { value: string }) => resolve(t.value)) as never);
      void pn.addListener?.("registrationError", (() => reject(new Error("Registrierung fehlgeschlagen"))) as never);
      void pn.register();
      setTimeout(() => reject(new Error("Zeitüberschreitung bei der Registrierung")), 15_000);
    });
    await api("POST", { kind: "FCM", token });
    return "Push ist auf diesem Gerät aktiv.";
  }
  if (kind === "desktop-app") {
    const p = await Notification.requestPermission();
    if (p !== "granted") throw new Error("Benachrichtigungen wurden nicht erlaubt.");
    return "Benachrichtigungen aktiv. Die Desktop-App läuft dafür im Infobereich weiter.";
  }
  if (kind === "ios-browser") throw new Error("Auf dem iPhone/iPad zuerst „Zum Home-Bildschirm“ hinzufügen und die App von dort öffnen.");
  if (!webPushSupported()) throw new Error("Dieser Browser unterstützt keine Push-Benachrichtigungen.");
  const p = await Notification.requestPermission();
  if (p !== "granted") throw new Error("Benachrichtigungen wurden im Browser nicht erlaubt.");
  const { publicKey } = (await api("GET")) as { publicKey: string };
  const reg = (await navigator.serviceWorker.getRegistration("/")) ?? (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) }));
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await api("POST", { kind: "WEB", endpoint: json.endpoint, keys: json.keys });
  return "Push ist auf diesem Gerät aktiv.";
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
