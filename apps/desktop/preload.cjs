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

/** Windows: kleines rotes Zahlen-Symbol für die Taskleiste (nur bei ungelesenen Benachrichtigungen) */
function badgeImage(count) {
  if (!count) return null;
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 32;
    const g = c.getContext("2d");
    g.fillStyle = "#e5484d";
    g.beginPath();
    g.arc(16, 16, 16, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#ffffff";
    g.font = `bold ${count > 99 ? 13 : count > 9 ? 17 : 20}px "Segoe UI", sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(count > 99 ? "99+" : String(count), 16, 17);
    return c.toDataURL("image/png");
  } catch {
    return null;
  }
}

contextBridge.exposeInMainWorld(
  "nexoraApp",
  Object.freeze({
    platform: "desktop",
    os: process.platform,
    focus: () => ipcRenderer.send("nexora:focus"),
    /** Autostart beim Anmelden: { supported, on } */
    getAutostart: () => ipcRenderer.invoke("nexora:autostart:get"),
    setAutostart: (on) => ipcRenderer.invoke("nexora:autostart:set", on === true),
    /** Hilfe „An Start / Taskleiste anheften“ */
    showPinHelp: () => ipcRenderer.send("nexora:pinhelp"),
    isActive: () => active,
    setBadge: (n) => {
      const count = Number.isFinite(n) ? Math.max(0, Math.min(999, Math.floor(n))) : 0;
      ipcRenderer.send("nexora:badge", count, process.platform === "win32" ? badgeImage(count) : null);
    },
  }),
);
