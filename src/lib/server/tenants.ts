import { spawn } from "node:child_process";
import path from "node:path";
import { mainDb, tenantClient, tenantDbName, tenantUrl } from "@/lib/server/db";

/**
 * Eigene Datenbank pro Discord-Server (Mehr-Server-Betrieb).
 * Kein "server-only": wird auch vom Server-Dienst (scripts/tenants.ts) genutzt.
 */

function runNode(args: string[], env: Record<string, string>) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd: process.cwd(), env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    child.stdout.on("data", (d) => (out += String(d)));
    child.stderr.on("data", (d) => (out += String(d)));
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${args.slice(0, 3).join(" ")} → Exit ${code}: ${out.slice(-800)}`))));
  });
}

/** Datenbank anlegen, Tabellen migrieren, Grunddaten (Rechte, Rollen, Kategorien) anlegen, Server-ID eintragen. */
export async function provisionTenant(guildId: string) {
  const name = tenantDbName(guildId); // prüft die ID
  await mainDb.$executeRawUnsafe(`CREATE DATABASE IF NOT EXISTS \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  const env = { DATABASE_URL: tenantUrl(guildId), SEED_OWNER_EMAIL: "", SEED_OWNER_PASSWORD: "" };
  await runNode([path.join("node_modules", "prisma", "build", "index.js"), "migrate", "deploy"], env);
  await runNode([path.join("node_modules", "tsx", "dist", "cli.mjs"), "prisma/seed.ts"], env);
  await tenantClient(guildId).discordSettings.upsert({ where: { id: "default" }, create: { id: "default", guildId }, update: { guildId } });
}

/** Nur Migrationen nachziehen (nach einem Update). */
export async function migrateTenant(guildId: string) {
  await runNode([path.join("node_modules", "prisma", "build", "index.js"), "migrate", "deploy"], { DATABASE_URL: tenantUrl(guildId) });
}

type AuthUser = { id: string; email: string; username: string; firstName: string | null; lastName: string | null; discordId: string | null; discordName: string | null; avatarPath: string | null };

/**
 * Konto im Server spiegeln: gleiche ID wie in der Hauptdatenbank, damit Zuweisungen, Autor:innen usw. funktionieren.
 * Wer einen Server laut Discord verwalten darf, ist dort Owner.
 */
export async function ensureMirrorUser(guildId: string, u: AuthUser) {
  const t = tenantClient(guildId);
  const include = { role: { include: { permissions: { select: { permissionKey: true } } } } } as const;
  const existing = await t.user.findUnique({ where: { id: u.id }, include });
  if (existing) return existing;
  const owner = await t.role.findUniqueOrThrow({ where: { name: "Owner" }, select: { id: true } });
  let username = u.username;
  for (let i = 2; await t.user.findUnique({ where: { username }, select: { id: true } }); i++) username = `${u.username}${i}`;
  return t.user.create({
    data: {
      id: u.id, email: u.email, username, firstName: u.firstName, lastName: u.lastName, discordId: u.discordId, discordName: u.discordName,
      avatarPath: u.avatarPath, roleId: owner.id, passwordHash: null, loginEnabled: true,
    },
    include,
  });
}
