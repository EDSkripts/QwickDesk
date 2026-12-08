/**
 * Datensicherung: PostgreSQL-Dump (gzip) + Kopie der hochgeladenen Dateien.
 *
 *   npm run backup                → backups/<Zeitstempel>/{database.sql.gz, uploads/}
 *   BACKUP_DIR=/mnt/backup npm run backup
 *
 * Benötigt pg_dump (PostgreSQL-Client-Tools) im PATH oder PG_DUMP_PATH.
 * Wiederherstellung: siehe docs/BACKUP.md
 */
import "dotenv/config";
import { spawn } from "node:child_process";
import { createWriteStream, existsSync } from "node:fs";
import { cp, mkdir, readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { createGzip } from "node:zlib";
import { db } from "@/lib/server/db";
import { recordError, recordEvent, SYSTEM_ACTOR } from "@/lib/server/events";

const BACKUP_DIR = path.resolve(process.env.BACKUP_DIR ?? "backups");
const KEEP = Math.max(1, Number(process.env.BACKUP_KEEP ?? 14));
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR ?? "./storage/uploads");

function findPgDump() {
  if (process.env.PG_DUMP_PATH) return process.env.PG_DUMP_PATH;
  // Lokale Entwicklung: pg_dump aus embedded-postgres verwenden, falls vorhanden
  const embedded = ["windows-x64", "linux-x64", "darwin-arm64", "darwin-x64", "linux-arm64"]
    .map((p) => path.resolve("node_modules", "@embedded-postgres", p, "native", "bin", process.platform === "win32" ? "pg_dump.exe" : "pg_dump"))
    .find(existsSync);
  return embedded ?? "pg_dump";
}

async function dumpDatabase(target: string) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL fehlt");
  const u = new URL(url);
  const args = ["--no-owner", "--no-privileges", "--format=plain", "-h", u.hostname, "-p", u.port || "5432", "-U", decodeURIComponent(u.username), u.pathname.slice(1)];
  // Passwort über Umgebungsvariable – erscheint nicht in der Prozessliste
  const child = spawn(findPgDump(), args, { env: { ...process.env, PGPASSWORD: decodeURIComponent(u.password) }, stdio: ["ignore", "pipe", "pipe"] });
  let stderr = "";
  child.stderr.on("data", (d) => (stderr += d));
  const done = new Promise<void>((resolve, reject) => {
    child.on("error", (e) => reject(new Error(`pg_dump konnte nicht gestartet werden (${e.message}). PG_DUMP_PATH setzen oder PostgreSQL-Client installieren.`)));
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`pg_dump beendet mit Code ${code}: ${stderr.trim().slice(0, 300)}`))));
  });
  await Promise.all([pipeline(child.stdout, createGzip({ level: 9 }), createWriteStream(target)), done]);
}

async function prune() {
  const entries = (await readdir(BACKUP_DIR, { withFileTypes: true })).filter((e) => e.isDirectory() && /^\d{8}-\d{6}$/.test(e.name)).map((e) => e.name).sort();
  const remove = entries.slice(0, Math.max(0, entries.length - KEEP));
  for (const name of remove) await rm(path.join(BACKUP_DIR, name), { recursive: true, force: true });
  return remove.length;
}

async function main() {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
  const dir = path.join(BACKUP_DIR, stamp);
  await mkdir(dir, { recursive: true });
  const started = Date.now();
  try {
    const dbFile = path.join(dir, "database.sql.gz");
    await dumpDatabase(dbFile);
    const size = (await stat(dbFile)).size;
    let files = false;
    if (existsSync(UPLOAD_DIR)) {
      await cp(UPLOAD_DIR, path.join(dir, "uploads"), { recursive: true });
      files = true;
    }
    const pruned = await prune();
    const secs = ((Date.now() - started) / 1000).toFixed(1);
    console.log(`✔ Backup erstellt: ${dir} (Datenbank ${(size / 1024).toFixed(0)} KB${files ? ", Uploads kopiert" : ""}, ${secs}s${pruned ? `, ${pruned} alte entfernt` : ""})`);
    await recordEvent({
      type: "backup_created", category: "system", module: "Backup", actor: SYSTEM_ACTOR, source: "SYSTEM", severity: "SUCCESS",
      summary: "Datensicherung erstellt", fields: [{ name: "Größe (DB)", value: `${(size / 1024).toFixed(0)} KB`, inline: true }, { name: "Dauer", value: `${secs} s`, inline: true }],
    });
  } catch (e) {
    await rm(dir, { recursive: true, force: true });
    await recordError("backup", e, "Datensicherung fehlgeschlagen");
    console.error("✖", e instanceof Error ? e.message : e);
    process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
}
void main();
