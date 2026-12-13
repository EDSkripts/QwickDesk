/** Übernimmt die gemeinsame Konfiguration und das App-Symbol aus apps/ in die Desktop-App (vor start/dist). */
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
fs.copyFileSync(path.join(root, "app.config.json"), path.join(__dirname, "app.config.json"));
fs.copyFileSync(path.join(root, "resources", "icon.png"), path.join(__dirname, "icon.png"));

// Versionsnummer der Desktop-App an die gemeinsame Version angleichen
const cfg = JSON.parse(fs.readFileSync(path.join(root, "app.config.json"), "utf8"));
const pkgPath = path.join(__dirname, "package.json");
const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
if (pkg.version !== cfg.version) {
  pkg.version = cfg.version;
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
}
console.log(`Desktop-App: ${cfg.appName} ${cfg.version} → ${process.env.NEXORA_APP_URL || cfg.appUrl}`);
