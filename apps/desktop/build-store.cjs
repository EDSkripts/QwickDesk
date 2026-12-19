/**
 * Baut das MSIX-Paket für den Microsoft Store.
 * Die Identität (Name, Herausgeber) kommt aus store.config.json – sie muss exakt den Werten
 * im Partner Center entsprechen. Ohne diese Werte entsteht nur ein lokales Testpaket.
 *
 * Windows-Werkzeuge (makeappx): electron-builder legt sie in einem Cache-Ordner mit „@“ im Namen ab.
 * Aus diesem Pfad starten sie auf neueren Windows-Builds nicht (Side-by-Side-Fehler) – darum wird
 * der Werkzeugsatz einmalig nach .winkit kopiert und von dort benutzt.
 */
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const store = require("./store.config.json");

const ready = store.identityName && store.publisher && store.publisherDisplayName;
const id = ready ? store : { identityName: "QwickDesk.Test", publisher: "CN=QwickDesk Test", publisherDisplayName: "QwickDesk (Test)" };
if (!ready) console.log("Hinweis: store.config.json ist noch leer – baue ein Testpaket (nicht für den Store).");
if (ready && !/^CN=/.test(id.publisher)) throw new Error("publisher muss mit CN= beginnen (aus dem Partner Center kopieren).");

const cli = path.join(__dirname, "node_modules", "electron-builder", "cli.js");
const run = (extraEnv) => execFileSync(process.execPath, [cli, "--win", "appx", "--x64",
  "-c.appx.identityName=" + id.identityName,
  "-c.appx.publisher=" + id.publisher,
  "-c.appx.publisherDisplayName=" + id.publisherDisplayName,
], { stdio: "inherit", cwd: __dirname, env: { ...process.env, ...extraEnv } });

/** Werkzeugsatz aus dem electron-builder-Cache nach .winkit kopieren (einmalig). */
function prepareKit() {
  const kit = path.join(__dirname, ".winkit");
  if (fs.existsSync(path.join(kit, "makeappx.exe"))) return kit;
  const cache = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "electron-builder", "Cache", "win-codesign@1.0.0");
  const bundle = fs.existsSync(cache) && fs.readdirSync(cache).find((d) => d.startsWith("windows-kits-bundle-"));
  if (!bundle) return null;
  fs.cpSync(path.join(cache, bundle, "x64"), kit, { recursive: true });
  fs.cpSync(path.join(cache, bundle, "appxAssets"), path.join(kit, "appxAssets"), { recursive: true });
  return kit;
}

let kit = prepareKit();
if (!kit) {
  // Erster Lauf: electron-builder lädt den Werkzeugsatz herunter (scheitert ggf. beim Packen) – danach mit Kopie erneut
  try { run({}); process.exit(0); } catch { kit = prepareKit(); if (!kit) throw new Error("Windows-Werkzeugsatz nicht gefunden."); }
}
run({ ELECTRON_BUILDER_WINDOWS_KITS_PATH: kit });
