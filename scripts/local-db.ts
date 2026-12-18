/**
 * Startet eine lokale MariaDB-Instanz für die Entwicklung (ohne Docker, ohne Installation).
 * Binärdateien: .data/mariadb-bin (offizielles ZIP von archive.mariadb.org, Version wie auf dem Server: 10.11).
 * Alternativ MARIADB_BIN_DIR auf ein vorhandenes MariaDB-bin-Verzeichnis setzen.
 * Daten liegen persistent in ./.data/mariadb.
 *
 *   npm run db:local
 */
import "dotenv/config";
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const port = Number(process.env.LOCAL_DB_PORT ?? 33069);
const dataDir = path.resolve(".data/mariadb");
const password = process.env.LOCAL_DB_PASSWORD ?? "nexora_local";
const binDir = path.resolve(process.env.MARIADB_BIN_DIR ?? ".data/mariadb-bin/bin");
const exe = (n: string) => path.join(binDir, process.platform === "win32" ? `${n}.exe` : n);

function client(sql: string) {
  const r = spawnSync(exe("mariadb"), ["-h", "127.0.0.1", "-P", String(port), "-u", "root", `-p${password}`, "-e", sql], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr);
}

async function main() {
  if (!existsSync(exe("mariadbd"))) {
    console.error(`[db] MariaDB nicht gefunden in ${binDir}. Siehe docs/INSTALLATION.md (lokale Datenbank).`);
    process.exit(1);
  }
  const fresh = !existsSync(path.join(dataDir, "mysql"));
  if (fresh) {
    console.log("[db] Initialisiere neue Datenbank in", dataDir);
    const r = spawnSync(exe("mariadb-install-db"), [`--datadir=${dataDir}`, `--password=${password}`], { stdio: "inherit" });
    if (r.status !== 0) process.exit(r.status ?? 1);
  }
  const server = spawn(exe("mariadbd"), [
    `--datadir=${dataDir}`, `--port=${port}`, "--bind-address=127.0.0.1",
    "--character-set-server=utf8mb4", "--collation-server=utf8mb4_unicode_ci", "--console",
  ], { stdio: ["ignore", "ignore", "pipe"] });
  server.stderr.on("data", (b: Buffer) => { const s = b.toString(); if (/ERROR/.test(s)) process.stderr.write(s); });
  server.on("exit", (code) => { console.log(`[db] MariaDB beendet (${code})`); process.exit(code ?? 0); });

  for (let i = 0; i < 60; i++) {
    try { client("SELECT 1"); break; } catch { await new Promise((r) => setTimeout(r, 500)); }
  }
  client("CREATE DATABASE IF NOT EXISTS nexora CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; CREATE USER IF NOT EXISTS 'nexora'@'%' IDENTIFIED BY '" + password + "'; GRANT ALL ON *.* TO 'nexora'@'%';");

  console.log(`[db] MariaDB läuft auf Port ${port}`);
  console.log(`[db] DATABASE_URL=mysql://nexora:${password}@127.0.0.1:${port}/nexora`);

  const shutdown = () => { console.log("\n[db] Stoppe MariaDB …"); server.kill(); };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[db] Fehler:", err);
  process.exit(1);
});
