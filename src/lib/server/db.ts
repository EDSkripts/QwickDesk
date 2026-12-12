import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { Prisma, PrismaClient } from "@/generated/prisma/client";

/**
 * Gemeinsamer Prisma-Client für Web-App, Bot und Worker.
 * Im Dev-Modus wird die Instanz über HMR-Reloads hinweg wiederverwendet.
 */
const globalForPrisma = globalThis as unknown as { prisma?: ReturnType<typeof createClient> };

/** MariaDB kennt keine Listen-Spalten: diese Felder liegen als JSON-Array vor und werden hier als string[] gelesen. */
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
const stringLists = Prisma.defineExtension({
  result: {
    ticketCategory: { supportRoleIds: { needs: { supportRoleIds: true }, compute: (r) => list(r.supportRoleIds) } },
    ticket: { extraDiscordIds: { needs: { extraDiscordIds: true }, compute: (r) => list(r.extraDiscordIds) } },
    applicationQuestion: { options: { needs: { options: true }, compute: (r) => list(r.options) } },
    document: { allowedRoleIds: { needs: { allowedRoleIds: true }, compute: (r) => list(r.allowedRoleIds) } },
    discordSettings: {
      supportRoleIds: { needs: { supportRoleIds: true }, compute: (r) => list(r.supportRoleIds) },
      teamRoleIds: { needs: { teamRoleIds: true }, compute: (r) => list(r.teamRoleIds) },
      applicationPingRoleIds: { needs: { applicationPingRoleIds: true }, compute: (r) => list(r.applicationPingRoleIds) },
    },
    customCommand: { allowedRoleIds: { needs: { allowedRoleIds: true }, compute: (r) => list(r.allowedRoleIds) } },
    poll: { options: { needs: { options: true }, compute: (r) => list(r.options) } },
  },
});

function createClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL ist nicht gesetzt (siehe .env.example)");
  const url = new URL(connectionString);
  const adapter = new PrismaMariaDb({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.slice(1),
    connectionLimit: Number(process.env.DB_POOL_SIZE ?? 5),
    timezone: "Z", // Zeitstempel immer in UTC
  });
  return new PrismaClient({ adapter, log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"] }).$extends(stringLists);
}

export const db = globalForPrisma.prisma ?? createClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

export type Db = typeof db;
/** Transaktions-Client oder normaler Client */
export type DbClient = Omit<Db, "$connect" | "$disconnect" | "$on" | "$transaction" | "$extends">;
