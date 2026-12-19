/**
 * Desktop-App (Electron) – Windows, macOS, Linux.
 *
 * Die App ist eine sichere Hülle um das Web-Dashboard: Oberfläche, Daten, Anmeldung und Rechte kommen
 * direkt vom Server. Dadurch ist der Funktionsumfang identisch mit dem Browser, Änderungen erscheinen in
 * Echtzeit (SSE) und neue Funktionen sind ohne App-Update sofort da.
 *
 * Sicherheit: kein Node.js im Webinhalt (contextIsolation + sandbox), nur die eigene HTTPS-Domain wird
 * in der App angezeigt, alles andere öffnet der Standardbrowser, Berechtigungsanfragen werden abgelehnt.
 *
 * Benachrichtigungen: Die App läuft beim Schließen im Infobereich (Tray) weiter, damit Ton und
 * Windows-/macOS-Mitteilungen auch ankommen, wenn das Fenster zu ist. Beenden über das Tray-Menü.
 */
const { app, BrowserWindow, Menu, Tray, dialog, ipcMain, nativeImage, session, shell, nativeTheme } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");

const config = JSON.parse(fs.readFileSync(path.join(__dirname, "app.config.json"), "utf8"));
const APP_URL = new URL(process.env.NEXORA_APP_URL || config.appUrl);
const START_URL = new URL(config.startPath || "/", APP_URL).toString();
/** Für Discord-Anmeldung (OAuth) erlaubte Fremd-Hosts innerhalb der App */
const AUTH_HOSTS = new Set(["discord.com", "www.discord.com"]);

nativeTheme.themeSource = "dark";
// Benachrichtigungston ohne vorherigen Klick erlauben (eigene App, nur eigene Domain wird geladen)
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

// Getrenntes Profil + eigene Windows-App-Kennung für automatische Tests: Testläufe dürfen weder die Anmeldung
// noch das Taskleisten-Symbol (Zahl, Mitteilungen) der installierten App berühren
const testProfile = process.env.NEXORA_USER_DATA;
if (testProfile) app.setPath("userData", testProfile);
app.setAppUserModelId(testProfile ? `${config.appId}.test` : config.appId);

// Nur eine Instanz: zweiter Start holt das vorhandene Fenster nach vorn
if (!app.requestSingleInstanceLock()) app.quit();

/** @type {BrowserWindow | null} */
let win = null;
/** @type {Tray | null} */
let tray = null;
let quitting = false;
let unread = 0;

// ───────────── Autostart (Windows/macOS über das System, Linux über ~/.config/autostart) ─────────────
const LOGIN_NAME = config.appName; // gleicher Eintrag wie im Installer (HKCU\…\Run „QwickDesk“)
const linuxAutostartFile = () => path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "autostart", "qwickdesk.desktop");
// Store-Version (MSIX): Windows verwaltet den Autostart selbst (Einstellungen > Apps > Autostart), die App darf ihn nicht setzen
const autostartSupported = () => app.isPackaged && !testProfile && !process.windowsStore;
function getAutostart() {
  if (!autostartSupported()) return false;
  if (process.platform === "linux") return fs.existsSync(linuxAutostartFile());
  return app.getLoginItemSettings({ args: ["--hidden"], name: LOGIN_NAME }).openAtLogin;
}
function setAutostart(on) {
  if (!autostartSupported()) return false;
  if (process.platform === "linux") {
    const file = linuxAutostartFile();
    if (on) {
      const exe = process.env.APPIMAGE || process.execPath;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, `[Desktop Entry]\nType=Application\nName=${config.appName}\nExec="${exe}" --hidden\nX-GNOME-Autostart-enabled=true\nTerminal=false\n`);
    } else if (fs.existsSync(file)) fs.rmSync(file);
  } else {
    app.setLoginItemSettings({ openAtLogin: !!on, openAsHidden: true, args: ["--hidden"], name: LOGIN_NAME, path: process.execPath });
  }
  return getAutostart();
}

/** Windows erlaubt Apps nicht, sich selbst an „Start“ anzuheften – wir zeigen den Eintrag im Startmenü-Ordner. */
async function showPinHelp() {
  const isWin = process.platform === "win32";
  const { response } = await dialog.showMessageBox(win ?? undefined, {
    type: "info",
    title: "An Start anheften",
    message: isWin ? "„QwickDesk“ an Start oder die Taskleiste anheften" : "App anheften",
    detail: isWin
      ? "1. Startmenü öffnen und „QwickDesk“ suchen\n2. Rechtsklick auf den Eintrag\n3. „An Start anheften“ bzw. „An Taskleiste anheften“ wählen\n\nTipp: Läuft die App, geht es auch per Rechtsklick auf ihr Symbol in der Taskleiste → „An Taskleiste anheften“."
      : process.platform === "darwin"
        ? "Rechtsklick auf das Symbol im Dock → Optionen → „Im Dock behalten“."
        : "Je nach Desktop: Rechtsklick auf das Symbol → „Zu Favoriten hinzufügen“ bzw. „An Leiste anheften“.",
    buttons: isWin ? ["Startmenü-Ordner zeigen", "OK"] : ["OK"],
    defaultId: isWin ? 1 : 0,
  });
  if (isWin && response === 0) {
    const dir = path.join(process.env.APPDATA || "", "Microsoft", "Windows", "Start Menu", "Programs");
    const lnk = path.join(dir, `${config.appName}.lnk`);
    if (fs.existsSync(lnk)) shell.showItemInFolder(lnk);
    else void shell.openPath(dir);
  }
}

const showWindow = () => {
  if (!win) return createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
};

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
  const ses = session.fromPartition("persist:qwickdesk");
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
      // Echtzeit-Abgleich und 30-Sekunden-Takt auch bei minimiertem/verstecktem Fenster
      backgroundThrottling: false,
    },
  });
  if (process.platform === "win32") {
    // Taskleisten-Symbol und App-Kennung fest an das Fenster binden (verhindert falsche Symbole aus dem Windows-Cache)
    if (app.isPackaged) {
      win.setAppDetails({ appId: testProfile ? `${config.appId}.test` : config.appId, appIconPath: process.execPath, appIconIndex: 0, relaunchCommand: `"${process.execPath}"`, relaunchDisplayName: config.appName });
    }
    // Start ohne Zahl am Symbol – die Seite meldet die echte Anzahl ungelesener Benachrichtigungen
    win.setOverlayIcon(null, "");
  }
  win.once("ready-to-show", () => {
    if (!process.argv.includes("--hidden")) win?.show();
  });
  // Schließen = in den Infobereich (Benachrichtigungen kommen weiter an); Beenden über das Tray-Menü
  win.on("close", (e) => {
    if (quitting || !tray) return;
    e.preventDefault();
    win?.hide();
  });
  win.on("closed", () => {
    win = null;
  });
  // Fensterzustand an die Seite melden (versteckt/minimiert/inaktiv → Windows-/macOS-Mitteilung statt Hinweis)
  const report = () => {
    if (!win || win.isDestroyed()) return;
    win.webContents.send("nexora:window", { active: win.isVisible() && !win.isMinimized() && win.isFocused() });
  };
  for (const ev of ["show", "hide", "minimize", "restore", "focus", "blur"]) win.on(ev, report);
  win.webContents.on("did-finish-load", report);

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
function buildAppMenu() {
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
      {
        label: "App",
        submenu: [
          { label: "Mit dem System starten (im Hintergrund)", type: "checkbox", checked: getAutostart(), enabled: autostartSupported(), click: (item) => { item.checked = setAutostart(item.checked); buildAppMenu(); } },
          { label: "An Start / Taskleiste anheften …", click: () => void showPinHelp() },
        ],
      },
    ]),
  );
}

app.on("second-instance", () => showWindow());

// Signale aus dem Preload – nur vom Hauptfenster mit eigener Domain
const fromMain = (e) => !!win && e.sender === win.webContents && isAppUrl(e.senderFrame?.url ?? "");
ipcMain.handle("nexora:autostart:get", (e) => (fromMain(e) ? { supported: autostartSupported(), on: getAutostart() } : null));
ipcMain.handle("nexora:autostart:set", (e, on) => {
  if (!fromMain(e) || typeof on !== "boolean") return null;
  const r = { supported: autostartSupported(), on: setAutostart(on) };
  buildAppMenu();
  return r;
});
ipcMain.on("nexora:pinhelp", (e) => {
  if (fromMain(e)) void showPinHelp();
});
ipcMain.on("nexora:focus", (e) => {
  if (fromMain(e)) showWindow();
});
ipcMain.on("nexora:badge", (e, n, png) => {
  if (!fromMain(e) || typeof n !== "number") return;
  const prev = unread;
  unread = n;
  app.setBadgeCount(n); // macOS/Linux: Zahl am Symbol
  // Windows: Zahl als kleines Symbol auf dem Taskleisten-Icon – nur bei ungelesenen Benachrichtigungen
  if (process.platform === "win32" && win) {
    const img = n > 0 && typeof png === "string" && png.startsWith("data:image/png;base64,") && png.length < 20_000 ? nativeImage.createFromDataURL(png) : null;
    win.setOverlayIcon(img && !img.isEmpty() ? img : null, n > 0 ? `${n} ungelesene Benachrichtigungen` : "");
  }
  tray?.setToolTip(n ? `${config.appName} – ${n} ungelesen` : config.appName);
  // Windows: Taskleiste blinkt bei neuen Benachrichtigungen, solange das Fenster nicht aktiv ist
  if (n > prev && win && !win.isFocused()) win.flashFrame(true);
});

function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, "icon.png")).resize({ width: isMac ? 18 : 32, height: isMac ? 18 : 32 });
  tray = new Tray(icon);
  tray.setToolTip(config.appName);
  const menu = () =>
    Menu.buildFromTemplate([
      { label: `${config.appName} öffnen`, click: showWindow },
      { label: "Benachrichtigungen", click: () => { showWindow(); win?.loadURL(new URL("/notifications", APP_URL).toString()); } },
      { type: "separator" },
      {
        label: "Mit dem System starten (im Hintergrund)",
        type: "checkbox",
        checked: getAutostart(),
        visible: autostartSupported(),
        click: (item) => { item.checked = setAutostart(item.checked); buildAppMenu(); },
      },
      { label: "An Start / Taskleiste anheften …", click: () => void showPinHelp() },
      { type: "separator" },
      { label: "Beenden", click: () => { quitting = true; app.quit(); } },
    ]);
  tray.setContextMenu(menu());
  tray.on("right-click", () => tray?.setContextMenu(menu()));
  tray.on("click", showWindow);
}

app.on("before-quit", () => {
  quitting = true;
  app.setBadgeCount(0); // keine Zahl am Symbol stehen lassen
  if (process.platform === "win32" && win && !win.isDestroyed()) win.setOverlayIcon(null, "");
});

// Zusätzliche Absicherung: keine Webviews, keine Navigation fremder Fenster
app.on("web-contents-created", (_e, contents) => {
  contents.on("will-attach-webview", (e) => e.preventDefault());
});

app.whenReady().then(() => {
  buildAppMenu();
  createWindow();
  try {
    createTray();
  } catch {
    tray = null; // ohne Infobereich (z. B. manche Linux-Desktops): Schließen beendet die App wie gewohnt
  }
  app.on("activate", () => {
    showWindow();
  });
});

app.on("window-all-closed", () => {
  if (!isMac) app.quit();
});
