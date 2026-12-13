/**
 * Desktop-App (Electron) – Windows, macOS, Linux.
 *
 * Die App ist eine sichere Hülle um das Web-Dashboard: Oberfläche, Daten, Anmeldung und Rechte kommen
 * direkt vom Server. Dadurch ist der Funktionsumfang identisch mit dem Browser, Änderungen erscheinen in
 * Echtzeit (SSE) und neue Funktionen sind ohne App-Update sofort da.
 *
 * Sicherheit: kein Node.js im Webinhalt (contextIsolation + sandbox), nur die eigene HTTPS-Domain wird
 * in der App angezeigt, alles andere öffnet der Standardbrowser, Berechtigungsanfragen werden abgelehnt.
 */
const { app, BrowserWindow, Menu, session, shell, nativeTheme } = require("electron");
const path = require("node:path");
const fs = require("node:fs");

const config = JSON.parse(fs.readFileSync(path.join(__dirname, "app.config.json"), "utf8"));
const APP_URL = new URL(process.env.NEXORA_APP_URL || config.appUrl);
const START_URL = new URL(config.startPath || "/", APP_URL).toString();
/** Für Discord-Anmeldung (OAuth) erlaubte Fremd-Hosts innerhalb der App */
const AUTH_HOSTS = new Set(["discord.com", "www.discord.com"]);

nativeTheme.themeSource = "dark";
app.setAppUserModelId(config.appId);

// Nur eine Instanz: zweiter Start holt das vorhandene Fenster nach vorn
if (!app.requestSingleInstanceLock()) app.quit();

/** @type {BrowserWindow | null} */
let win = null;

const isAppUrl = (u) => {
  try {
    const url = new URL(u);
    return url.origin === APP_URL.origin;
  } catch {
    return false;
  }
};
const isAuthUrl = (u) => {
  try {
    const url = new URL(u);
    return url.protocol === "https:" && AUTH_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
};
const openExternal = (u) => {
  try {
    const url = new URL(u);
    if (url.protocol === "https:" || url.protocol === "http:" || url.protocol === "mailto:") shell.openExternal(url.toString());
  } catch {
    /* ungültige URL ignorieren */
  }
};

function createWindow() {
  // Eigene, dauerhafte Sitzung: Anmeldung bleibt nach Neustart erhalten (HttpOnly-Session-Cookie des Servers)
  const ses = session.fromPartition("persist:maavim");
  ses.setPermissionRequestHandler((_wc, permission, cb) => cb(permission === "clipboard-sanitized-write" || permission === "notifications"));
  ses.setUserAgent(`${ses.getUserAgent()} NexoraApp/${app.getVersion()} (Desktop)`);

  win = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 380,
    minHeight: 560,
    title: config.appName,
    backgroundColor: "#000000",
    icon: path.join(__dirname, "icon.png"),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      session: ses,
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: true,
    },
  });
  win.once("ready-to-show", () => win?.show());

  const wc = win.webContents;
  // Links mit target=_blank: eigene Seiten in neuem App-Fenster, Rest im Standardbrowser
  wc.setWindowOpenHandler(({ url }) => {
    if (isAppUrl(url)) return { action: "allow", overrideBrowserWindowOptions: { autoHideMenuBar: true, backgroundColor: "#000000" } };
    openExternal(url);
    return { action: "deny" };
  });
  wc.on("will-navigate", (e, url) => {
    if (isAppUrl(url) || isAuthUrl(url) || url.startsWith("file://")) return;
    e.preventDefault();
    openExternal(url);
  });

  // Ohne Verbindung: lokale Offline-Seite, die automatisch neu verbindet
  wc.on("did-fail-load", (_e, code, _desc, url, isMainFrame) => {
    if (!isMainFrame || code === -3 /* ABORTED */) return;
    win?.loadFile(path.join(__dirname, "offline.html"), { query: { url: url || START_URL, health: new URL("/api/health", APP_URL).toString() } });
  });

  win.loadURL(START_URL);
}

const isMac = process.platform === "darwin";
Menu.setApplicationMenu(
  Menu.buildFromTemplate([
    ...(isMac ? [{ role: "appMenu" }] : []),
    { label: "Bearbeiten", submenu: [{ role: "undo", label: "Rückgängig" }, { role: "redo", label: "Wiederholen" }, { type: "separator" }, { role: "cut", label: "Ausschneiden" }, { role: "copy", label: "Kopieren" }, { role: "paste", label: "Einfügen" }, { role: "selectAll", label: "Alles auswählen" }] },
    {
      label: "Ansicht",
      submenu: [
        { role: "reload", label: "Neu laden" },
        { label: "Zum Dashboard", accelerator: "CmdOrCtrl+Shift+H", click: () => win?.loadURL(START_URL) },
        { type: "separator" },
        { role: "resetZoom", label: "Originalgröße" },
        { role: "zoomIn", label: "Vergrößern" },
        { role: "zoomOut", label: "Verkleinern" },
        { type: "separator" },
        { role: "togglefullscreen", label: "Vollbild" },
      ],
    },
    { label: "Fenster", submenu: [{ role: "minimize", label: "Minimieren" }, { role: "close", label: "Schließen" }] },
  ]),
);

app.on("second-instance", () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});

// Zusätzliche Absicherung: keine Webviews, keine Navigation fremder Fenster
app.on("web-contents-created", (_e, contents) => {
  contents.on("will-attach-webview", (e) => e.preventDefault());
});

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (!isMac) app.quit();
});
