import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { mainDb, markRequestTenant, requestedTenant, setTenantVerifier } from "@/lib/server/db";
import { ensureMirrorUser } from "@/lib/server/tenants";
import { loadAccess } from "@/lib/server/access-control";
import { sha256 } from "@/lib/server/crypto";
import { can, canAny, type AccessContext, type PermissionKey } from "@/lib/permissions";
import { readSessionToken } from "./session";

/**
 * Data Access Layer: einzige Stelle, an der die Session gegen die Datenbank geprüft wird.
 * Jede Seite, jede Server Action und jede Route ruft requireUser/requirePermission auf –
 * der Proxy macht nur eine optimistische Cookie-Prüfung.
 */

export type CurrentUser = {
  id: string;
  email: string;
  username: string;
  displayName: string;
  firstName: string | null;
  lastName: string | null;
  avatarPath: string | null;
  discordId: string | null;
  /** Persönlicher Farbverlauf (roh, mit parseTheme lesen) */
  theme: unknown;
  sessionId: string;
  /** Gewählter Discord-Server (eigene Datenbank) oder null = Hauptserver */
  tenant: { guildId: string; name: string; iconHash: string | null } | null;
  access: AccessContext;
  role: { id: string; name: string; color: string; position: number };
  /** QwickDesk-Team: Rolle in der Hauptverwaltung mit „platform.manage“ (unabhängig vom gewählten Server) */
  platformAdmin: boolean;
};

/** Angemeldeter Nutzer laut Sitzung – auch wenn er wegen des Wartungsmodus gerade ausgesperrt ist. */
export const getSessionUser = cache(async (): Promise<CurrentUser | null> => {
  const token = await readSessionToken();
  if (!token) return unauthenticated();
  // Sitzungen und Konten liegen immer in der Hauptdatenbank
  const session = await mainDb.session.findUnique({
    where: { id: sha256(token) },
    include: {
      user: { include: { role: { include: { permissions: { select: { permissionKey: true } } } } } },
    },
  });
  if (!session || session.revokedAt || session.expiresAt < new Date()) return unauthenticated();
  const u = session.user;
  if (u.status !== "ACTIVE" || !u.loginEnabled) return unauthenticated();

  // Aktivität gedrosselt aktualisieren (max. alle 5 Minuten)
  if (Date.now() - session.lastSeenAt.getTime() > 5 * 60_000) {
    await mainDb.$transaction([
      mainDb.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } }),
      mainDb.user.update({ where: { id: u.id }, data: { lastActiveAt: new Date() } }),
    ]);
  }

  // Server-Auswahl prüfen: nur wer den Server laut Discord verwalten darf und dessen Datenbank eingerichtet ist
  let tenant: CurrentUser["tenant"] = null;
  let role = u.role;
  const wanted = requestedTenant();
  if (wanted) {
    const [access, guild] = await Promise.all([
      mainDb.userGuild.findFirst({ where: { userId: u.id, guildId: wanted, canManage: true } }),
      mainDb.guild.findFirst({ where: { id: wanted, tenantReadyAt: { not: null } }, select: { name: true, iconHash: true } }),
    ]);
    if (access && guild) {
      tenant = { guildId: wanted, name: guild.name, iconHash: guild.iconHash };
      role = (await ensureMirrorUser(wanted, u)).role;
    }
  }
  // Ab hier greift „db“ auf die Datenbank des geprüften Servers zu (oder die Hauptdatenbank)
  markRequestTenant(tenant?.guildId ?? null);

  return {
    id: u.id,
    email: u.email,
    username: u.username,
    firstName: u.firstName,
    lastName: u.lastName,
    displayName: [u.firstName, u.lastName].filter(Boolean).join(" ") || u.username,
    avatarPath: u.avatarPath,
    discordId: u.discordId,
    theme: u.theme,
    sessionId: session.id,
    tenant,
    platformAdmin: u.role.permissions.some((p) => p.permissionKey === "platform.manage"),
    role: { id: role.id, name: role.name, color: role.color, position: role.position },
    access: {
      roleId: role.id,
      roleName: role.name,
      rolePosition: role.position,
      permissions: new Set(role.permissions.map((p) => p.permissionKey)),
    },
  };
});

/**
 * Nutzer mit Zugang zum Dashboard. Im Wartungsmodus nur das QwickDesk-Team – das gilt damit
 * automatisch für alle Seiten, Aktionen und Schnittstellen.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const user = await getSessionUser();
  if (!user || user.platformAdmin || !(await loadAccess()).maintenance) return user;
  return unauthenticated();
});

/** Nicht angemeldet: kein Server-Kontext, nur Hauptdatenbank. */
function unauthenticated() {
  markRequestTenant(null);
  return null;
}

// Datenzugriffe, die vor der Prüfung starten, warten auf getCurrentUser (pro Anfrage nur einmal ausgeführt)
setTenantVerifier(() => getCurrentUser());

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  // Wartungsmodus: zur Startseite, dort steht der Hinweis
  if (!user) redirect((await getSessionUser()) ? "/" : "/login");
  return user;
}

/** Startseite für angemeldete Nutzer: Dashboard, wenn erlaubt – sonst die eigene Server-Liste (Discord-Kunden ohne gewählten Server). */
export function homePath(user: CurrentUser) {
  return can(user.access, "dashboard.view") ? "/dashboard" : "/servers";
}

export async function requirePermission(perm: PermissionKey | PermissionKey[]): Promise<CurrentUser> {
  const user = await requireUser();
  const ok = Array.isArray(perm) ? canAny(user.access, perm) : can(user.access, perm);
  // Ohne Dashboard-Recht (z. B. Discord-Kunde ohne gewählten Server) gibt es keine Sackgasse, sondern die Server-Liste
  if (!ok) redirect(can(user.access, "dashboard.view") ? "/forbidden" : "/servers");
  return user;
}

export function hasPerm(user: CurrentUser | null, perm: PermissionKey) {
  return can(user?.access, perm);
}

export function actorOf(user: CurrentUser) {
  return { id: user.id, label: user.displayName };
}

/** Akteur für alles rund um Tickets: nur Benutzername (Datenschutz – Klarnamen nie in Tickets/Discord). */
export function ticketActorOf(user: CurrentUser) {
  return { id: user.id, label: user.username };
}
