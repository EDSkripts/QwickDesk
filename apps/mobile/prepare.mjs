/**
 * Erzeugt die lokal mitgelieferte Offline-Seite der Mobile-App (www/offline.html) mit der
 * konfigurierten Server-Adresse. Wird vor `cap sync` ausgeführt.
 */
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";

const cfg = JSON.parse(readFileSync(new URL("../app.config.json", import.meta.url), "utf8"));
const appUrl = new URL(process.env.NEXORA_APP_URL || cfg.appUrl);
const start = new URL(cfg.startPath || "/", appUrl).toString();
const health = new URL("/api/health", appUrl).toString();

copyFileSync(new URL("../resources/icon.png", import.meta.url), new URL("./www/icon.png", import.meta.url));
writeFileSync(
  new URL("./www/offline.html", import.meta.url),
  `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Offline · ${cfg.appName}</title>
<style>
  :root { color-scheme: dark; }
  html, body { height: 100%; margin: 0; }
  body { display: grid; place-items: center; background: #000; color: #ededed; font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; padding: env(safe-area-inset-top) 24px env(safe-area-inset-bottom); }
  main { max-width: 380px; text-align: center; }
  img { width: 72px; height: 72px; border-radius: 18px; }
  h1 { font-size: 20px; font-weight: 600; letter-spacing: -0.02em; margin: 20px 0 6px; }
  p { color: #a1a1a1; margin: 0 0 22px; }
  button { font: inherit; font-weight: 500; color: #000; background: #ededed; border: 0; border-radius: 10px; padding: 10px 18px; }
  small { display: block; margin-top: 18px; color: #6b6b6b; font-size: 12px; }
</style>
</head>
<body>
<main>
  <img src="icon.png" alt="">
  <h1>Keine Verbindung</h1>
  <p>Das Dashboard ist gerade nicht erreichbar. Sobald die Verbindung zurück ist, geht es automatisch weiter.</p>
  <button type="button" id="retry">Erneut versuchen</button>
  <small>Warte auf Verbindung …</small>
</main>
<script>
  const START = ${JSON.stringify(start)}, HEALTH = ${JSON.stringify(health)};
  const go = () => { location.href = START; };
  const check = () => fetch(HEALTH, { cache: "no-store" }).then((r) => r.ok && go()).catch(() => {});
  document.getElementById("retry").addEventListener("click", go);
  addEventListener("online", check);
  setInterval(check, 4000);
</script>
</body>
</html>
`,
);
console.log(`Mobile-App: ${cfg.appName} ${cfg.version} → ${start}`);
