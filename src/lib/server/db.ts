import { AsyncLocalStorage } from "node:async_hooks";
import { t as tt } from "@/lib/i18n";
import "@/lib/i18n/register"; // Sprache und Wörterbuch für Web, Bot, Worker und Musik-Bot
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external";
import { Prisma, PrismaClient } from "@/generated/prisma/client";

/**
 * Prisma-Clients für Web-App, Bot und Worker.
 *
 * Mehr-Server-Betrieb: Jeder verwaltete Discord-Server hat eine EIGENE Datenbank (mb_<guildId>).
 * „db“ ist eine Weiche, die je Anfrage den passenden Client wählt:
 *  1. explizit per withTenant(guildId, fn) (Skripte, öffentliche Schnittstellen)
 *  2. im Dashboard: geprüfter Server der aktuellen Anfrage (markRequestTenant nach Rechteprüfung)
 *  3. im Bot/Worker-Prozess eines Servers: TENANT_GUILD
 *  4. sonst die Hauptdatenbank (Anmeldung, Konten, Server-Liste und der Hauptserver selbst)
 * Ist im Dashboard ein Server gewählt, aber noch nicht geprüft, wird NICHT auf die Hauptdatenbank
 * ausgewichen, sondern abgebrochen – so können sich Daten verschiedener Server nie vermischen.
 * Im Dev-Modus werden die Instanzen über HMR-Reloads hinweg wiederverwendet.
 */
type Client = ReturnType<typeof createClient>;
const globalForPrisma = globalThis as unknown as {
  prisma?: Client;
  tenantClients?: Map<string, Client>;
  tenantMarks?: WeakMap<object, string | null>;
  tenantAls?: AsyncLocalStorage<string>;
};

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

function createClient(connectionString = process.env.DATABASE_URL, poolSize = Number(process.env.DB_POOL_SIZE ?? 5)) {
  if (!connectionString) throw new Error(tt("DATABASE_URL ist nicht gesetzt (siehe .env.example)"));
  const url = new URL(connectionString);
  const adapter = new PrismaMariaDb({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.slice(1),
    connectionLimit: poolSize,
    timezone: "Z", // Zeitstempel immer in UTC
  });
  return new PrismaClient({ adapter, log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"] }).$extends(stringLists);
}

/** Hauptdatenbank: Konten, Sitzungen, Server-Liste, eigene Bots – und der Hauptserver. */
export const mainDb: Client = globalForPrisma.prisma ?? createClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = mainDb;

const tenantClients = (globalForPrisma.tenantClients ??= new Map());
const tenantMarks = (globalForPrisma.tenantMarks ??= new WeakMap());
const tenantAls = (globalForPrisma.tenantAls ??= new AsyncLocalStorage<string>());

/** Cookie mit dem im Dashboard gewählten Server */
export const TENANT_COOKIE = "mb_server";
const GUILD_ID = /^\d{15,25}$/;
const MAX_CLIENTS = Number(process.env.TENANT_MAX_CLIENTS ?? 40);

export function isGuildId(id: unknown): id is string {
  return typeof id === "string" && GUILD_ID.test(id);
}

export function tenantDbName(guildId: string) {
  if (!isGuildId(guildId)) throw new Error(tt("Ungültige Server-ID"));
  return `mb_${guildId}`;
}

export function tenantUrl(guildId: string) {
  const u = new URL(process.env.DATABASE_URL ?? "");
  u.pathname = `/${tenantDbName(guildId)}`;
  return u.toString();
}

/** Client für die Datenbank eines Servers (wenige Verbindungen, älteste werden bei Bedarf geschlossen). */
export function tenantClient(guildId: string): Client {
  const hit = tenantClients.get(guildId);
  if (hit) {
    tenantClients.delete(guildId);
    tenantClients.set(guildId, hit);
    return hit;
  }
  const c = createClient(tenantUrl(guildId), Number(process.env.TENANT_POOL_SIZE ?? 3));
  tenantClients.set(guildId, c);
  while (tenantClients.size > MAX_CLIENTS) {
    const [oldId, old] = tenantClients.entries().next().value as [string, Client];
    tenantClients.delete(oldId);
    void old.$disconnect().catch(() => undefined);
  }
  return c;
}

function requestStore(): { cookies?: unknown } | undefined {
  try {
    return workUnitAsyncStorage.getStore() as { cookies?: unknown } | undefined;
  } catch {
    return undefined;
  }
}

/** Gewählter Server laut Cookie (ungeprüft) – synchron aus dem Anfrage-Speicher von Next. */
export function requestedTenant(): string | null {
  const store = requestStore();
  const jar = store?.cookies as { get?: (n: string) => { value: string } | undefined } | undefined;
  const v = typeof jar?.get === "function" ? jar.get(TENANT_COOKIE)?.value : undefined;
  return isGuildId(v) ? v : null;
}

/** Nach der Rechteprüfung: Server für die laufende Dashboard-Anfrage festlegen (null = Hauptdatenbank). */
export function markRequestTenant(guildId: string | null) {
  const store = requestStore();
  if (store) tenantMarks.set(store, guildId);
}

/** Code explizit in der Datenbank eines Servers ausführen. */
export function withTenant<T>(guildId: string, fn: () => T): T {
  if (!isGuildId(guildId)) throw new Error(tt("Ungültige Server-ID"));
  return tenantAls.run(guildId, fn);
}

/** Aktiver Server oder null (= Hauptdatenbank). Wirft, wenn ein gewählter Server nicht geprüft ist. */
export function currentTenant(): string | null {
  const explicit = tenantAls.getStore();
  if (explicit) return explicit;
  const store = requestStore();
  if (store) {
    if (tenantMarks.has(store)) return tenantMarks.get(store) ?? null;
    if (requestedTenant()) throw new TenantNotVerifiedError();
    return null;
  }
  return isGuildId(process.env.TENANT_GUILD) ? process.env.TENANT_GUILD : null;
}

export class TenantNotVerifiedError extends Error {
  constructor() {
    super(tt("Server-Auswahl noch nicht geprüft – Datenzugriff blockiert"));
  }
}

/**
 * Prüfung der Server-Auswahl (registriert von lib/auth/dal.ts: getCurrentUser markiert die Anfrage).
 * Wird gebraucht, wenn eine Seite schon Daten lädt, während das Layout die Prüfung noch ausführt.
 */
let verifier: (() => Promise<unknown>) | null = null;
export function setTenantVerifier(fn: () => Promise<unknown>) {
  verifier = fn;
}

function resolvedClient(): Client | null {
  try {
    const t = currentTenant();
    return t ? tenantClient(t) : mainDb;
  } catch (e) {
    if (e instanceof TenantNotVerifiedError) return null;
    throw e;
  }
}

/** Nach der Prüfung den richtigen Client liefern – oder endgültig abbrechen. */
async function verifiedClient(): Promise<Client> {
  if (verifier) await verifier();
  const t = currentTenant(); // wirft weiterhin, wenn die Auswahl nicht erlaubt war
  return t ? tenantClient(t) : mainDb;
}

/** Platzhalter für db.<modell>.<methode>(…), solange die Prüfung noch läuft. */
function deferred(prop: PropertyKey): unknown {
  const call = (path: PropertyKey[], args: unknown[]) =>
    verifiedClient().then((c) => {
      let target = c as unknown as Record<PropertyKey, unknown>;
      let owner: unknown = c;
      for (const k of path.slice(0, -1)) { owner = target[k]; target = owner as Record<PropertyKey, unknown>; }
      const last = path[path.length - 1]!;
      const fn = target[last] as (...a: unknown[]) => unknown;
      return fn.apply(target, args);
    });
  const fnProxy = (path: PropertyKey[]): unknown =>
    new Proxy(function () {} as unknown as object, {
      get: (_t, k) => (k === "then" ? undefined : fnProxy([...path, k])),
      apply: (_t, _this, args) => call(path, args as unknown[]),
    });
  return fnProxy([prop]);
}

/** Weiche: wählt bei jedem Zugriff den Client des aktiven Servers. */
export const db: Client = new Proxy({} as Client, {
  get(_t, prop) {
    const c = resolvedClient() as unknown as Record<PropertyKey, unknown> | null;
    if (!c) return deferred(prop);
    const v = c[prop];
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(c) : v;
  },
});

export type Db = Client;
/** Transaktions-Client oder normaler Client */
export type DbClient = Omit<Db, "$connect" | "$disconnect" | "$on" | "$transaction" | "$extends">;
