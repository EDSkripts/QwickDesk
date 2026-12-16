import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "@/lib/server/db";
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
  access: AccessContext;
  role: { id: string; name: string; color: string; position: number };
};

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = await readSessionToken();
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { id: sha256(token) },
    include: {
      user: { include: { role: { include: { permissions: { select: { permissionKey: true } } } } } },
    },
  });
  if (!session || session.revokedAt || session.expiresAt < new Date()) return null;
  const u = session.user;
  if (u.status !== "ACTIVE" || !u.loginEnabled) return null;

  // Aktivität gedrosselt aktualisieren (max. alle 5 Minuten)
  if (Date.now() - session.lastSeenAt.getTime() > 5 * 60_000) {
    await db.$transaction([
      db.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } }),
      db.user.update({ where: { id: u.id }, data: { lastActiveAt: new Date() } }),
    ]);
  }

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
    role: { id: u.role.id, name: u.role.name, color: u.role.color, position: u.role.position },
    access: {
      roleId: u.role.id,
      roleName: u.role.name,
      rolePosition: u.role.position,
      permissions: new Set(u.role.permissions.map((p) => p.permissionKey)),
    },
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requirePermission(perm: PermissionKey | PermissionKey[]): Promise<CurrentUser> {
  const user = await requireUser();
  const ok = Array.isArray(perm) ? canAny(user.access, perm) : can(user.access, perm);
  if (!ok) redirect("/forbidden");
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
