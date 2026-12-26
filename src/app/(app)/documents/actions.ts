"use server";

import { z } from "zod";
import { t } from "@/lib/i18n";
import { redirect } from "next/navigation";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { deleteStoredFile } from "@/lib/server/storage";

const docSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(2).max(150),
  description: z.string().trim().max(500).optional(),
  content: z.string().max(100_000).optional(),
  categoryId: z.string().optional(),
  allowedRoleIds: z.union([z.string(), z.array(z.string())]).optional().transform((v) => (v ? (Array.isArray(v) ? v : [v]) : [])),
});

export const saveDocument = secureAction("documents.manage", docSchema, async (input, user) => {
  const existing = input.id ? await db.document.findUnique({ where: { id: input.id } }) : null;
  if (input.id && !existing) throw new ActionError(t("Dokument nicht gefunden."));
  if (input.allowedRoleIds.length) {
    const n = await db.role.count({ where: { id: { in: input.allowedRoleIds } } });
    if (n !== input.allowedRoleIds.length) throw new ActionError(t("Unbekannte Rolle ausgewählt."));
  }
  const data = { title: input.title, description: input.description ?? null, content: input.content ?? null, categoryId: input.categoryId || null, allowedRoleIds: input.allowedRoleIds };
  const doc = await db.$transaction(async (tx) => {
    const d = existing
      ? await tx.document.update({ where: { id: existing.id }, data: { ...data, version: existing.content !== data.content ? { increment: 1 } : undefined } })
      : await tx.document.create({ data: { ...data, authorId: user.id } });
    await recordEvent(
      {
        type: existing ? "document_updated" : "document_created", category: "communication", module: "Dokumente", actor: actorOf(user), source: "WEB",
        summary: t("Dokument „{0}“ {1}", d.title, existing ? `aktualisiert (v${d.version})` : "angelegt"), report: !existing,
        audit: { action: existing ? "update" : "create", entityType: "Document", entityId: d.id, oldValue: existing ? { title: existing.title, allowedRoleIds: existing.allowedRoleIds, version: existing.version } : undefined, newValue: { title: d.title, allowedRoleIds: d.allowedRoleIds, version: d.version } },
      },
      tx,
    );
    return d;
  });
  return { ok: true, data: { id: doc.id }, message: t("Dokument gespeichert.") };
});

export const deleteDocument = secureAction("documents.manage", z.object({ id: z.string() }), async ({ id }, user) => {
  const d = await db.document.findUnique({ where: { id }, include: { attachments: true } });
  if (!d) throw new ActionError(t("Dokument nicht gefunden."));
  await db.$transaction(async (tx) => {
    await tx.document.delete({ where: { id } });
    await recordEvent({ type: "document_deleted", category: "communication", module: "Dokumente", actor: actorOf(user), source: "WEB", severity: "WARNING", summary: t("Dokument „{0}“ gelöscht", d.title), audit: { action: "delete", entityType: "Document", entityId: id, oldValue: { title: d.title } } }, tx);
  });
  await Promise.all(d.attachments.map((a) => (a.storagePath ? deleteStoredFile(a.storagePath).catch(() => undefined) : undefined)));
  redirect("/documents");
});

export const deleteDocumentAttachment = secureAction("documents.manage", z.object({ id: z.string() }), async ({ id }, user) => {
  const a = await db.attachment.findUnique({ where: { id } });
  if (!a?.documentId) throw new ActionError(t("Datei nicht gefunden."));
  await db.attachment.delete({ where: { id } });
  if (a.storagePath) await deleteStoredFile(a.storagePath).catch(() => undefined);
  await recordEvent({ type: "file_deleted", category: "communication", module: "Dokumente", actor: actorOf(user), source: "WEB", report: false, summary: t("Datei „{0}“ entfernt", a.filename), audit: { action: "delete", entityType: "Attachment", entityId: id } });
  return { ok: true };
});

export const saveDocumentCategory = secureAction("documents.manage", z.object({ id: z.string().optional(), name: z.string().trim().min(2).max(60) }), async (input) => {
  const dup = await db.documentCategory.findFirst({ where: { name: { equals: input.name }, ...(input.id ? { id: { not: input.id } } : {}) } });
  if (dup) throw new ActionError(t("Kategorie existiert bereits."));
  if (input.id) await db.documentCategory.update({ where: { id: input.id }, data: { name: input.name } });
  else await db.documentCategory.create({ data: { name: input.name, position: await db.documentCategory.count() } });
  return { ok: true, message: t("Kategorie gespeichert.") };
});

export const deleteDocumentCategory = secureAction("documents.manage", z.object({ id: z.string() }), async ({ id }) => {
  await db.documentCategory.delete({ where: { id } });
  return { ok: true, message: t("Kategorie gelöscht – Dokumente bleiben ohne Kategorie erhalten.") };
});
