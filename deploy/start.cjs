/**
 * Startdatei für Plesk (Node.js / Phusion Passenger) – liegt im Deploy-Paket neben server.js.
 *
 * 1. Lädt ../nexora.env (außerhalb des Webroots, nicht im Repository), falls vorhanden.
 * 2. Führt ausstehende Datenbank-Migrationen aus (prisma/migrations, kompatibel zu `prisma migrate deploy`).
 * 3. Legt beim allerersten Start Rollen, Rechte und das Owner-Konto an (SEED_OWNER_*).
 * 4. Startet den Next.js-Server.
 */
/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS-Startdatei für Passenger */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return false;
  for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const i = line.indexOf("=");
    if (i < 1) continue;
    const key = line.slice(0, i).trim();
    let val = line.slice(i + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    if (process.env[key] === undefined || process.env[key] === "") process.env[key] = val;
  }
  return true;
}

async function migrate() {
  const mariadb = await import("mariadb"); // Standalone-Tracing enthält nur den ESM-Einstieg
  const u = new URL(process.env.DATABASE_URL);
  const conn = await mariadb.createConnection({
    host: u.hostname, port: Number(u.port || 3306), user: decodeURIComponent(u.username), password: decodeURIComponent(u.password),
    database: u.pathname.slice(1), multipleStatements: true, timezone: "Z",
  });
  try {
    // Mehrere Passenger-Prozesse können gleichzeitig starten → Sperre
    await conn.query("SELECT GET_LOCK('nexora_migrate', 120)");
    await conn.query(`CREATE TABLE IF NOT EXISTS _prisma_migrations (
      id VARCHAR(36) NOT NULL PRIMARY KEY, checksum VARCHAR(64) NOT NULL, finished_at DATETIME(3) NULL,
      migration_name VARCHAR(255) NOT NULL, logs TEXT NULL, rolled_back_at DATETIME(3) NULL,
      started_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), applied_steps_count INT UNSIGNED NOT NULL DEFAULT 0
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    const applied = new Set((await conn.query("SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL")).map((r) => r.migration_name));
    const dir = path.join(__dirname, "prisma", "migrations");
    const pending = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && !applied.has(e.name)).map((e) => e.name).sort();
    for (const name of pending) {
      const sql = fs.readFileSync(path.join(dir, name, "migration.sql"), "utf8");
      const id = crypto.randomUUID();
      await conn.query("INSERT INTO _prisma_migrations (id, checksum, migration_name, started_at) VALUES (?, ?, ?, NOW(3))", [id, crypto.createHash("sha256").update(sql).digest("hex"), name]);
      try {
        await conn.query(sql);
      } catch (e) {
        await conn.query("UPDATE _prisma_migrations SET logs = ? WHERE id = ?", [String(e && e.message).slice(0, 4000), id]);
        throw new Error(`Migration ${name} fehlgeschlagen: ${e && e.message}`);
      }
      await conn.query("UPDATE _prisma_migrations SET finished_at = NOW(3), applied_steps_count = 1 WHERE id = ?", [id]);
      console.log(`[start] Migration angewendet: ${name}`);
    }
    const [{ n }] = await conn.query("SELECT COUNT(*) AS n FROM `User`");
    return Number(n) === 0;
  } finally {
    await conn.query("SELECT RELEASE_LOCK('nexora_migrate')").catch(() => undefined);
    await conn.end();
  }
}

async function main() {
  if (loadEnvFile(path.resolve(__dirname, "..", "nexora.env"))) console.log("[start] Konfiguration aus nexora.env geladen");
  process.env.NODE_ENV = "production";
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL fehlt – nexora.env neben httpdocs anlegen (siehe docs/PLESK.md)");
  if (process.env.SKIP_MIGRATIONS !== "true") {
    const empty = await migrate();
    if (empty) {
      if (process.env.SEED_OWNER_EMAIL && process.env.SEED_OWNER_PASSWORD) {
        console.log("[start] Leere Datenbank – Ersteinrichtung …");
        await (await import("./seed.mjs")).default;
      } else console.warn("[start] Leere Datenbank, aber SEED_OWNER_EMAIL/SEED_OWNER_PASSWORD fehlen – kein Login möglich.");
    }
  }
  require("./server.js");
}

main().catch((e) => {
  console.error("[start] Start fehlgeschlagen:", e);
  process.exit(1);
});
