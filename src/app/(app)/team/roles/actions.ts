"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { assertRoleBelow } from "@/lib/server/guards";
import { OWNER_POSITION, PERMISSIONS, can, isPermissionKey } from "@/lib/permissions";

const roleSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Name zu kurz").max(40),
  description: z.string().trim().max(300).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  position: z.coerce.number().int().min(0).max(999),
  discordRoleId: z.string().trim().regex(/^\d{17,20}$/, "Discord-Rollen-ID: 17–20 Ziffern").optional().or(z.literal("").transform(() => undefined)),
});

export const saveRole = secureAction("roles.manage", roleSchema, async (input, user) => {
  assertRoleBelow(user, input.position, "eine Rolle mit dieser Rangstufe");
  const dup = await db.role.findFirst({ where: { name: { equals: input.name, mode: "insensitive" }, ...(input.id ? { NOT: { id: input.id } } : {}) } });
  if (dup) throw new ActionError("Eine Rolle mit diesem Namen existiert bereits.");

  const data = { name: input.name, description: input.description || null, color: input.color, position: input.position, discordRoleId: input.discordRoleId ?? null };
  await db.$transaction(async (tx) => {
    let before = null;
    if (input.id) {
      before = await tx.role.findUnique({ where: { id: input.id } });
      if (!before) throw new ActionError("Rolle nicht gefunden.");
      if (before.isSystem) throw new ActionError("Die Owner-Rolle kann nicht bearbeitet werden.");
      assertRoleBelow(user, before.position);
    }
    const role = input.id ? await tx.role.update({ where: { id: input.id }, data }) : await tx.role.create({ data });
    await recordEvent(
      {
        type: input.id ? "role_updated" : "role_created", category: "roles", module: "Rollen & Rechte", actor: actorOf(user), source: "WEB",
        summary: input.id ? `Rolle „${role.name}“ aktualisiert` : `Rolle „${role.name}“ erstellt`, fields: [{ name: "Rolle", value: role.name }],
        audit: { action: input.id ? "update" : "create", entityType: "Role", entityId: role.id, oldValue: before, newValue: data },
      },
      tx,
    );
  });
  revalidatePath("/team/roles");
  return { ok: true, message: "Rolle gespeichert." };
});

export const setRolePermissions = secureAction(
  "roles.manage",
  z.object({ roleId: z.string(), permissions: z.array(z.string()) }),
  async ({ roleId, permissions }, user) => {
    const role = await db.role.findUnique({ where: { id: roleId }, include: { permissions: true } });
    if (!role) throw new ActionError("Rolle nicht gefunden.");
    if (role.position >= OWNER_POSITION) throw new ActionError("Owner besitzt immer alle Rechte.");
    assertRoleBelow(user, role.position);
    const next = permissions.filter(isPermissionKey);
    // Niemand kann Rechte vergeben, die er selbst nicht besitzt (Privilege Escalation verhindern)
    const forbidden = next.filter((p) => !can(user.access, p));
    if (forbidden.length) throw new ActionError(`Du kannst Rechte nicht vergeben, die du selbst nicht besitzt: ${forbidden.map((p) => PERMISSIONS[p].label).join(", ")}`);

    const before = role.permissions.map((p) => p.permissionKey).sort();
    const added = next.filter((p) => !before.includes(p));
    const removed = before.filter((p) => !next.includes(p as never));
    if (!added.length && !removed.length) return { ok: true, message: "Keine Änderungen." };

    await db.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId } });
      await tx.rolePermission.createMany({ data: next.map((permissionKey) => ({ roleId, permissionKey })) });
      await recordEvent(
        {
          type: "permissions_changed", category: "roles", module: "Rollen & Rechte", actor: actorOf(user), source: "WEB", severity: "SECURITY",
          summary: `Berechtigungen der Rolle „${role.name}“ geändert (+${added.length} / −${removed.length})`,
          fields: [
            { name: "Rolle", value: role.name },
            { name: "Hinzugefügt", value: added.map((p) => PERMISSIONS[p].label).join(", ") || "—", inline: false },
            { name: "Entfernt", value: removed.map((p) => PERMISSIONS[p as keyof typeof PERMISSIONS]?.label ?? p).join(", ") || "—", inline: false },
          ],
          audit: { action: "permissions", entityType: "Role", entityId: roleId, oldValue: before, newValue: next.sort() },
        },
        tx,
      );
    });
    revalidatePath("/team/roles");
    return { ok: true, message: "Berechtigungen gespeichert." };
  },
);

export const deleteRole = secureAction("roles.manage", z.object({ id: z.string() }), async ({ id }, user) => {
  const role = await db.role.findUnique({ where: { id }, include: { _count: { select: { users: true } } } });
  if (!role) throw new ActionError("Rolle nicht gefunden.");
  if (role.isSystem) throw new ActionError("Systemrollen können nicht gelöscht werden.");
  assertRoleBelow(user, role.position);
  if (role._count.users > 0) throw new ActionError(`Die Rolle ist noch ${role._count.users} Benutzer(n) zugewiesen.`);
  await db.$transaction(async (tx) => {
    await tx.role.delete({ where: { id } });
    await recordEvent(
      {
        type: "role_deleted", category: "roles", module: "Rollen & Rechte", actor: actorOf(user), source: "WEB", severity: "WARNING",
        summary: `Rolle „${role.name}“ gelöscht`, audit: { action: "delete", entityType: "Role", entityId: id, oldValue: { name: role.name } },
      },
      tx,
    );
  });
  revalidatePath("/team/roles");
  return { ok: true, message: "Rolle gelöscht." };
});
