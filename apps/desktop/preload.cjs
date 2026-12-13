/**
 * Preload: stellt dem Dashboard bewusst KEINE Node-/System-Funktionen bereit.
 * Nur eine unveränderliche Kennung (Desktop-App) und zwei eng begrenzte Signale an das Hauptfenster:
 * „Fenster nach vorn holen“ (Klick auf eine Mitteilung) und „Anzahl ungelesener Benachrichtigungen“,
 * dazu der Fensterzustand (sichtbar + aktiv), damit Mitteilungen erscheinen, wenn das Fenster im Hintergrund ist.
 */
const { contextBridge, ipcRenderer } = require("electron");

let active = true;
ipcRenderer.on("nexora:window", (_e, state) => {
  active = !!state?.active;
});

contextBridge.exposeInMainWorld(
  "nexoraApp",
  Object.freeze({
    platform: "desktop",
    os: process.platform,
    focus: () => ipcRenderer.send("nexora:focus"),
    isActive: () => active,
    setBadge: (n) => ipcRenderer.send("nexora:badge", Number.isFinite(n) ? Math.max(0, Math.min(999, Math.floor(n))) : 0),
  }),
);
