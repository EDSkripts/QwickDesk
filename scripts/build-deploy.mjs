/**
 * Baut das Deploy-Paket für Plesk (Node.js) in ./.deploy – nach `npm run build` ausführen.
 * Inhalt: Next.js-Standalone-Server, statische Dateien, Migrationen, gebündelter Seed, Startdatei.
 * Wird von .github/workflows/deploy.yml in den Branch `deploy` geschoben, den Plesk automatisch abruft.
 *
 *   npm run build && node scripts/build-deploy.mjs
 */
import { build } from "esbuild";
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

/** Ersetzt alle Symlinks unter dir durch echte Kopien ihres Ziels (cpSync mit dereference greift nicht verschachtelt). */
function materializeSymlinks(dir) {
  let n = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (lstatSync(p).isSymbolicLink()) {
      const target = realpathSync(p);
      rmSync(p, { force: true });
      cpSync(target, p, { recursive: true, dereference: true });
      n++;
      if (lstatSync(p).isDirectory()) n += materializeSymlinks(p);
    } else if (e.isDirectory()) n += materializeSymlinks(p);
  }
  return n;
}

const out = path.resolve(".deploy");
const standalone = path.resolve(".next/standalone");
if (!existsSync(path.join(standalone, "server.js"))) throw new Error("Kein Standalone-Build gefunden – zuerst `npm run build` ausführen.");

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
// dereference: Next legt in .next/node_modules Symlinks an (z. B. @prisma/client-<hash>) – Plesk-Git übernimmt sie nicht
cpSync(standalone, out, { recursive: true, dereference: true });
const links = materializeSymlinks(out);
if (links) console.log(`  ${links} Symlink(s) durch echte Ordner ersetzt`);
// Standalone kopiert keine statischen Assets und keine lokale .env
cpSync(".next/static", path.join(out, ".next/static"), { recursive: true });
if (existsSync("public")) cpSync("public", path.join(out, "public"), { recursive: true });
rmSync(path.join(out, ".env"), { force: true });
cpSync("prisma/migrations", path.join(out, "prisma/migrations"), { recursive: true });
cpSync("deploy/start.cjs", path.join(out, "start.cjs"));

// Seed als eine Datei (nutzt die node_modules des Standalone-Pakets)
await build({
  entryPoints: ["prisma/seed.ts"],
  outfile: path.join(out, "seed.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  tsconfig: "tsconfig.json",
  // Nur Pakete, die im Standalone-Paket sicher auf oberster Ebene liegen (mariadb, natives argon2); Rest wird eingebündelt
  external: ["@node-rs/argon2", "mariadb"],
  // Gebündelte CommonJS-Teile (z. B. dotenv) brauchen require
  banner: { js: 'import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);' },
  logLevel: "warning",
});

// Datei-Tracing von Next.js zieht wegen dynamischer Pfade (Uploads) das ganze Projekt mit – zur Laufzeit unnötig
for (const p of ["src", "docs", "tests", "bot", "worker", "scripts", "deploy", "Dockerfile", "docker-compose.yml", "AGENTS.md", "CLAUDE.md",
  "components.json", "eslint.config.mjs", "next.config.ts", "prisma.config.ts", "tsconfig.json", "tsconfig.tsbuildinfo", "vitest.config.mts",
  "prisma/schema.prisma", "prisma/seed.ts", ".github", "storage", "backups"]) rmSync(path.join(out, p), { recursive: true, force: true });

// Passenger startet die App neu, sobald sich tmp/restart.txt ändert
mkdirSync(path.join(out, "tmp"), { recursive: true });
writeFileSync(path.join(out, "tmp/restart.txt"), new Date().toISOString() + "\n");
writeFileSync(path.join(out, "README.md"), "# NEXORA – Deploy-Paket\n\nAutomatisch erzeugt von GitHub Actions (`.github/workflows/deploy.yml`). Nicht von Hand bearbeiten.\nStartdatei: `start.cjs`. Einrichtung: `docs/PLESK.md` im Branch `main`.\n");
console.log("✔ Deploy-Paket erstellt:", out);
