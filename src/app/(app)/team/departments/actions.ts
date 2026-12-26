"use server";

import { revalidatePath } from "next/cache";
import { t } from "@/lib/i18n";
import { z } from "zod";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";

const schema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Name zu kurz").max(60),
  description: z.string().trim().max(500).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#3b82f6"),
  leadIds: z.array(z.string()).max(20).default([]),
});

export const saveDepartment = secureAction("departments.manage", schema, async (input, user) => {
  const dup = await db.department.findFirst({ where: { name: { equals: input.name }, ...(input.id ? { NOT: { id: input.id } } : {}) } });
  if (dup) throw new ActionError(t("Eine Abteilung mit diesem Namen existiert bereits."));
  const leadIds = [...new Set(input.leadIds)];
  if (leadIds.length) {
    const found = await db.user.count({ where: { id: { in: leadIds } } });
    if (found !== leadIds.length) throw new ActionError(t("Mindestens eine ausgewählte Leitung existiert nicht mehr."));
  }
  const data = { name: input.name, description: input.description || null, color: input.color };
  const leads = leadIds.map((id) => ({ id }));
  await db.$transaction(async (tx) => {
    const before = input.id ? await tx.department.findUnique({ where: { id: input.id }, include: { leads: { select: { id: true } } } }) : null;
    const dep = input.id
      ? await tx.department.update({ where: { id: input.id }, data: { ...data, leads: { set: leads } } })
      : await tx.department.create({ data: { ...data, leads: { connect: leads } } });
    await recordEvent(
      {
        type: input.id ? "department_updated" : "department_created", category: "team", module: "Abteilungen", actor: actorOf(user), source: "WEB",
        summary: input.id ? t("Abteilung „{0}“ aktualisiert", dep.name) : t("Abteilung „{0}“ erstellt", dep.name),
        fields: [{ name: t("Abteilung"), value: dep.name }],
        audit: { action: input.id ? "update" : "create", entityType: "Department", entityId: dep.id, oldValue: before ? { ...before, leads: before.leads.map((l) => l.id) } : null, newValue: { ...data, leadIds } },
      },
      tx,
    );
  });
  revalidatePath("/team/departments");
  return { ok: true, message: t("Abteilung gespeichert.") };
});

export const deleteDepartment = secureAction("departments.manage", z.object({ id: z.string() }), async ({ id }, user) => {
  const dep = await db.department.findUnique({ where: { id }, include: { _count: { select: { members: true } } } });
  if (!dep) throw new ActionError(t("Abteilung nicht gefunden."));
  await db.$transaction(async (tx) => {
    await tx.department.delete({ where: { id } });
    await recordEvent(
      {
        type: "department_deleted", category: "team", module: "Abteilungen", actor: actorOf(user), source: "WEB", severity: "WARNING",
        summary: t("Abteilung „{0}“ gelöscht ({1} Mitglieder ohne Abteilung)", dep.name, dep._count.members),
        audit: { action: "delete", entityType: "Department", entityId: id, oldValue: { name: dep.name } },
      },
      tx,
    );
  });
  revalidatePath("/team/departments");
  return { ok: true, message: t("Abteilung gelöscht.") };
});
