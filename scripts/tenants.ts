/**
 * Server-Dienst (Mehr-Server-Betrieb).
 *
 * - richtet angeforderte Server-Datenbanken ein (mb_<guildId>: anlegen, migrieren, Grunddaten)
 * - startet pro eingerichtetem Server einen Bot- und einen Worker-Prozess (TENANT_GUILD=<id>)
 *   mit dem eigenen Bot des Servers oder – falls keiner hinterlegt ist – dem Master-Bot-Token
 * - startet abgestürzte Prozesse neu, beendet Prozesse entfernter Server
 * - zieht beim Start die Migrationen aller Server-Datenbanken nach
 *
 * Start: npm run tenants
 */
import "dotenv/config";
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { mainDb, tenantClient } from "@/lib/server/db";
import { decryptSecret } from "@/lib/server/crypto";
import { migrateTenant, provisionTenant } from "@/lib/server/tenants";

const TICK_MS = 10_000;
const TSX = path.join("node_modules", "tsx", "dist", "cli.mjs");

type Proc = { child: ChildProcess; token: string; restarts: number; startedAt: number };
const procs = new Map<string, Proc>(); // Schlüssel: "<guildId>:bot" / "<guildId>:worker"
let stopping = false;

function log(...a: unknown[]) {
  console.log(`[tenants ${new Date().toISOString().slice(11, 19)}]`, ...a);
}

async function masterToken() {
  const s = await mainDb.discordSettings.findUnique({ where: { id: "default" }, select: { botTokenEnc: true } });
  if (s?.botTokenEnc) {
    try { return decryptSecret(s.botTokenEnc); } catch { /* Schlüssel geändert → Umgebungsvariable */ }
  }
  return process.env.DISCORD_BOT_TOKEN ?? "";
}

function start(key: string, guildId: string, kind: "bot" | "worker", token: string, restarts = 0) {
  const script = kind === "bot" ? "bot/index.ts" : "worker/index.ts";
  const child = spawn(process.execPath, [TSX, script], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      TENANT_GUILD: guildId,
      TENANT_BOT_TOKEN: token,
      DISCORD_GUILD_ID: guildId,
      // Fortschritts-Reports gehören dem Betreiber, nicht den einzelnen Servern
      DISCORD_WEBHOOK_URL: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const prefix = `[${guildId.slice(-6)}:${kind}]`;
  child.stdout?.on("data", (d) => process.stdout.write(String(d).split("\n").filter(Boolean).map((l) => `${prefix} ${l}\n`).join("")));
  child.stderr?.on("data", (d) => process.stderr.write(String(d).split("\n").filter(Boolean).map((l) => `${prefix} ${l}\n`).join("")));
  child.on("exit", (code) => {
    const p = procs.get(key);
    if (p?.child !== child) return;
    procs.delete(key);
    if (stopping) return;
    // Neustart mit wachsender Pause (max. 5 Minuten), Zähler zurücksetzen nach stabiler Laufzeit
    const stable = Date.now() - p.startedAt > 10 * 60_000;
    const n = stable ? 0 : p.restarts + 1;
    const wait = Math.min(300_000, 5_000 * 2 ** Math.min(n, 6));
    log(`${key} beendet (Code ${code}) – Neustart in ${Math.round(wait / 1000)} s`);
    retryCounts.set(key, n);
    blockedUntil.set(key, Date.now() + wait);
  });
  procs.set(key, { child, token, restarts, startedAt: Date.now() });
  log(`${key} gestartet (PID ${child.pid})`);
}

const retryCounts = new Map<string, number>();
const blockedUntil = new Map<string, number>();

async function provisionRequested() {
  const pending = await mainDb.guild.findMany({ where: { tenantRequestedAt: { not: null }, tenantReadyAt: null, tenantError: null }, take: 3 });
  for (const g of pending) {
    log(`Richte Datenbank für ${g.name} (${g.id}) ein …`);
    try {
      await provisionTenant(g.id);
      await mainDb.guild.update({ where: { id: g.id }, data: { tenantReadyAt: new Date(), tenantError: null } });
      log(`Datenbank für ${g.id} bereit`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await mainDb.guild.update({ where: { id: g.id }, data: { tenantError: msg.slice(0, 2000) } });
      log(`Einrichtung ${g.id} fehlgeschlagen:`, msg.slice(0, 300));
    }
  }
}

async function startDesired() {
  const [ready, customs, master] = await Promise.all([
    mainDb.guild.findMany({ where: { tenantReadyAt: { not: null } }, select: { id: true, leftAt: true } }),
    mainDb.customBot.findMany({ where: { enabled: true } }),
    masterToken(),
  ]);
  const custom = new Map(customs.map((c) => [c.guildId, c]));
  const wanted = new Map<string, { guildId: string; kind: "bot" | "worker"; token: string }>();
  for (const g of ready) {
    const own = custom.get(g.id);
    let token = "";
    if (own) {
      try { token = decryptSecret(own.tokenEnc); } catch {
        await mainDb.customBot.update({ where: { guildId: g.id }, data: { status: "ERROR", lastError: "Token kann nicht entschlüsselt werden – bitte neu hinterlegen." } });
      }
    } else if (!g.leftAt) {
      token = master;
    }
    if (!token) continue; // Kein Bot für diesen Server (Master Bot nicht drauf, kein eigener Bot)
    wanted.set(`${g.id}:bot`, { guildId: g.id, kind: "bot", token });
    wanted.set(`${g.id}:worker`, { guildId: g.id, kind: "worker", token });
  }
  // Entfernte Server oder geänderter Token → Prozess beenden (wird danach ggf. neu gestartet)
  for (const [key, p] of procs) {
    const w = wanted.get(key);
    if (!w || w.token !== p.token) {
      log(`${key} wird beendet${w ? " (Token geändert)" : ""}`);
      procs.delete(key);
      p.child.kill();
    }
  }
  for (const [key, w] of wanted) {
    if (procs.has(key) || (blockedUntil.get(key) ?? 0) > Date.now()) continue;
    start(key, w.guildId, w.kind, w.token, retryCounts.get(key) ?? 0);
  }
  // Status der eigenen Bots aus dem Herzschlag des Bot-Prozesses (in der Server-Datenbank)
  for (const c of customs) {
    const ready = await mainDb.guild.findFirst({ where: { id: c.guildId, tenantReadyAt: { not: null } }, select: { id: true } });
    if (!ready) continue;
    const hb = await tenantClient(c.guildId).botStatus.findUnique({ where: { id: "bot" } }).catch(() => null);
    const online = !!hb?.online && !!hb.lastHeartbeat && Date.now() - hb.lastHeartbeat.getTime() < 90_000;
    const failing = (retryCounts.get(`${c.guildId}:bot`) ?? 0) >= 2;
    const next = online ? { status: "ONLINE", lastError: null } : failing ? { status: "ERROR", lastError: "Der Bot kann sich nicht bei Discord anmelden – Token und Intents (Server Members, Message Content) prüfen." } : null;
    if (next && (next.status !== c.status || next.lastError !== c.lastError)) await mainDb.customBot.update({ where: { guildId: c.guildId }, data: next });
  }
}

async function migrateAll() {
  const ready = await mainDb.guild.findMany({ where: { tenantReadyAt: { not: null } }, select: { id: true } });
  for (const g of ready) {
    try { await migrateTenant(g.id); } catch (e) { log(`Migration ${g.id} fehlgeschlagen:`, e instanceof Error ? e.message.slice(0, 300) : e); }
  }
  if (ready.length) log(`${ready.length} Server-Datenbank(en) auf aktuellem Stand`);
}

let busy = false;
async function tick() {
  if (busy || stopping) return;
  busy = true;
  try {
    // Herzschlag für die Statusseite
    const value = { heartbeat: new Date().toISOString(), processes: procs.size };
    await mainDb.setting.upsert({ where: { key: "tenants" }, create: { key: "tenants", value }, update: { value } }).catch(() => undefined);
    await provisionRequested();
    await startDesired();
  } catch (e) {
    log("Fehler:", e instanceof Error ? e.message : e);
  } finally {
    busy = false;
  }
}

function shutdown() {
  stopping = true;
  log("Beende alle Server-Prozesse …");
  for (const p of procs.values()) p.child.kill();
  setTimeout(() => process.exit(0), 3_000);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

(async () => {
  log("Server-Dienst gestartet");
  await migrateAll();
  await tick();
  setInterval(() => void tick(), TICK_MS);
})();
