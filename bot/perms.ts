import type { GuildMember, Interaction } from "discord.js";
import { PermissionFlagsBits } from "discord.js";
import { db } from "@/lib/server/db";
import { OWNER_POSITION, type PermissionKey } from "@/lib/permissions";
import { displayName } from "@/lib/format";
import type { Actor } from "@/lib/server/events";
import { settings } from "./context";

export type LinkedUser = { id: string; label: string; username: string; perms: Set<string>; owner: boolean };

/** Discord-Nutzer → verknüpfter, aktiver QwickDesk-Benutzer inkl. Berechtigungen */
export async function linkedUser(discordId: string): Promise<LinkedUser | null> {
  const u = await db.user.findUnique({ where: { discordId }, include: { role: { include: { permissions: true } } } });
  if (!u || u.status !== "ACTIVE") return null;
  return { id: u.id, label: displayName(u), username: u.username, perms: new Set(u.role.permissions.map((p) => p.permissionKey)), owner: u.role.position >= OWNER_POSITION };
}

export function hasPerm(u: LinkedUser | null, perm: PermissionKey) {
  return !!u && (u.owner || u.perms.has(perm));
}

export function memberHasRole(member: GuildMember | null | undefined, roleIds: string[]) {
  return !!member && roleIds.some((r) => member.roles.cache.has(r));
}

export function isGuildAdmin(member: GuildMember | null | undefined) {
  return !!member?.permissions.has(PermissionFlagsBits.Administrator);
}

/** Support-Mitarbeiter: verknüpft mit tickets.reply ODER Discord-Support-Rolle (global oder der Ticketkategorie) */
export async function isTicketStaff(member: GuildMember | null | undefined, categorySupportRoles: string[] = []) {
  if (!member) return false;
  if (memberHasRole(member, [...settings().supportRoleIds, ...categorySupportRoles])) return true;
  return hasPerm(await linkedUser(member.id), "tickets.reply");
}

/** Wie actorFor, aber für Tickets: nur Benutzernamen, nie Klarnamen. */
export async function ticketActorFor(interactionOrMember: Interaction | GuildMember): Promise<Actor> {
  const user = "user" in interactionOrMember ? interactionOrMember.user : (interactionOrMember as GuildMember).user;
  const linked = await linkedUser(user.id);
  return linked ? { id: linked.id, label: linked.username } : { id: null, label: user.username };
}

export async function actorFor(interactionOrMember: Interaction | GuildMember): Promise<Actor> {
  const user = "user" in interactionOrMember ? interactionOrMember.user : (interactionOrMember as GuildMember).user;
  const linked = await linkedUser(user.id);
  return linked ? { id: linked.id, label: linked.label } : { id: null, label: user.globalName ?? user.username };
}
