import type { Prisma } from "@/generated/prisma/client";
import { OWNER_POSITION, type PermissionKey } from "@/lib/permissions";
import { db, type DbClient } from "./db";

export type NotificationInput = { type: string; title: string; body?: string; link?: string };

export async function notifyUsers(userIds: (string | null | undefined)[], n: NotificationInput, client: DbClient = db) {
  const ids = [...new Set(userIds.filter((x): x is string => !!x))];
  if (!ids.length) return;
  await client.notification.createMany({ data: ids.map((userId) => ({ userId, ...n })) });
}

/** Alle aktiven Benutzer, die eine bestimmte Berechtigung besitzen (inkl. Owner). */
export async function usersWithPermission(perm: PermissionKey, client: DbClient = db) {
  const users = await client.user.findMany({
    where: {
      status: "ACTIVE",
      role: { OR: [{ position: { gte: OWNER_POSITION } }, { permissions: { some: { permissionKey: perm } } }] },
    },
    select: { id: true },
  });
  return users.map((u) => u.id);
}

export async function notifyPermission(perm: PermissionKey, n: NotificationInput, exceptUserId?: string | null, client: DbClient = db) {
  const ids = (await usersWithPermission(perm, client)).filter((id) => id !== exceptUserId);
  await notifyUsers(ids, n, client);
}

/** Auftrag an den Discord-Bot (Web → Discord). dedupeKey verhindert Doppelaufträge. */
export async function enqueueDiscord(type: string, payload: Prisma.InputJsonValue, dedupeKey?: string, client: DbClient = db) {
  if (dedupeKey) {
    await client.discordOutbox.upsert({ where: { dedupeKey }, create: { type, payload, dedupeKey }, update: {} });
    return;
  }
  await client.discordOutbox.create({ data: { type, payload } });
}
