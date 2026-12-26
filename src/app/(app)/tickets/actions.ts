"use server";

import { z } from "zod";
import { t as tt } from "@/lib/i18n";
import { redirect } from "next/navigation";
import { ActionError, secureAction } from "@/lib/auth/action";
import { hasPerm, ticketActorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { enqueueDiscord } from "@/lib/server/notify";
import { deleteStoredFile } from "@/lib/server/storage";
import { ticketNo } from "@/lib/format";
import { TEBEX_ID_RE } from "@/lib/ticket-templates";
import { parseEscalation } from "@/lib/ticket-escalation";
import { notifyUsers } from "@/lib/server/notify";
import { TicketError, addTicketMessage, addTicketNote, assignTicket, createTicket, setTicketStatus, updateTicketMeta } from "@/lib/services/tickets";

/** TicketError aus dem Service → verständliche Fehlermeldung im UI */
async function wrap<T>(fn: () => Promise<T>) {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof TicketError) throw new ActionError(e.message);
    throw e;
  }
}

const PRIORITY = z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]);

export const createTicketAction = secureAction(
  "tickets.edit",
  z.object({
    categoryId: z.string().min(1, "Kategorie wählen"),
    subject: z.string().trim().min(3, "Betreff zu kurz").max(200),
    description: z.string().trim().max(4000).optional(),
    priority: PRIORITY.default("NORMAL"),
    creatorDiscordId: z.string().trim().regex(/^\d{17,20}$/, "Ungültige Discord-ID").optional(),
  }),
  async (input, user) => {
    const t = await wrap(() =>
      createTicket({
        categoryId: input.categoryId, subject: input.subject, description: input.description, priority: input.priority,
        creatorDiscordId: input.creatorDiscordId ?? user.discordId ?? null, creatorName: user.username, creatorUserId: user.id, source: "WEB", actor: ticketActorOf(user),
      }),
    );
    return { ok: true, data: { number: t.number }, message: tt("Ticket {0} erstellt.", ticketNo(t.number)) };
  },
);

export const replyTicket = secureAction(
  "tickets.reply",
  z.object({
    ticketId: z.string(), content: z.string().trim().min(1, "Nachricht ist leer").max(4000), attachmentIds: z.array(z.string()).max(5).default([]),
    replyToId: z.string().optional(),
  }),
  async (input, user) => {
    await wrap(() =>
      addTicketMessage({
        ticketId: input.ticketId, content: input.content, source: "WEB", authorName: user.username, authorUserId: user.id, authorDiscordId: user.discordId,
        isStaff: true, attachmentIds: input.attachmentIds, replyToId: input.replyToId ?? null,
      }),
    );
    return { ok: true };
  },
);

export const addNote = secureAction("tickets.reply", z.object({ ticketId: z.string(), content: z.string().trim().min(1).max(4000) }), async (input, user) => {
  await addTicketNote({ ticketId: input.ticketId, content: input.content, actor: ticketActorOf(user) });
  return { ok: true, message: tt("Interne Notiz gespeichert.") };
});

export const deleteNote = secureAction("tickets.reply", z.object({ id: z.string() }), async ({ id }, user) => {
  const n = await db.ticketNote.findUnique({ where: { id } });
  if (!n) throw new ActionError(tt("Notiz nicht gefunden."));
  if (n.authorId !== user.id && !hasPerm(user, "tickets.edit")) throw new ActionError(tt("Nur eigene Notizen können gelöscht werden."));
  await db.ticketNote.delete({ where: { id } });
  return { ok: true };
});

export const claimTicket = secureAction("tickets.reply", z.object({ ticketId: z.string() }), async ({ ticketId }, user) => {
  await wrap(() => assignTicket({ ticketId, assigneeId: user.id, actor: ticketActorOf(user), source: "WEB" }));
  return { ok: true, message: tt("Ticket übernommen.") };
});

export const assignTicketAction = secureAction("tickets.edit", z.object({ ticketId: z.string(), assigneeId: z.string().optional() }), async (input, user) => {
  await wrap(() => assignTicket({ ticketId: input.ticketId, assigneeId: input.assigneeId ?? null, actor: ticketActorOf(user), source: "WEB" }));
  return { ok: true, message: tt("Zuweisung gespeichert.") };
});

export const updateTicketMetaAction = secureAction(
  "tickets.edit",
  z.object({ ticketId: z.string(), priority: PRIORITY.optional(), categoryId: z.string().optional() }),
  async (input, user) => {
    await wrap(() => updateTicketMeta({ ...input, actor: ticketActorOf(user), source: "WEB" }));
    return { ok: true };
  },
);

export const setStatusAction = secureAction(
  ["tickets.reply", "tickets.close"],
  z.object({ ticketId: z.string(), status: z.enum(["OPEN", "IN_PROGRESS", "WAITING", "CLOSED", "ARCHIVED"]), reason: z.string().trim().max(300).optional() }),
  async (input, user) => {
    const t = await db.ticket.findUnique({ where: { id: input.ticketId }, select: { status: true } });
    if (!t) throw new ActionError(tt("Ticket nicht gefunden."));
    const closingOrReopening = input.status === "CLOSED" || input.status === "ARCHIVED" || t.status === "CLOSED" || t.status === "ARCHIVED";
    if (closingOrReopening && !hasPerm(user, "tickets.close")) throw new ActionError(tt("Keine Berechtigung zum Schließen/Wiedereröffnen."));
    await wrap(() => setTicketStatus({ ticketId: input.ticketId, status: input.status, reason: input.reason, actor: ticketActorOf(user), source: "WEB" }));
    return { ok: true, message: tt("Status aktualisiert.") };
  },
);

export const manageParticipant = secureAction(
  "tickets.edit",
  z.object({ ticketId: z.string(), discordId: z.string().trim().regex(/^\d{17,20}$/, "Ungültige Discord-ID"), mode: z.enum(["add", "remove"]) }),
  async (input, user) => {
    const t = await db.ticket.findUnique({ where: { id: input.ticketId } });
    if (!t) throw new ActionError(tt("Ticket nicht gefunden."));
    const ids = new Set(t.extraDiscordIds);
    if (input.mode === "add") ids.add(input.discordId);
    else ids.delete(input.discordId);
    await db.$transaction(async (tx) => {
      await tx.ticket.update({ where: { id: t.id }, data: { extraDiscordIds: [...ids] } });
      await tx.ticketMessage.create({
        data: { ticketId: t.id, source: "SYSTEM", authorName: "System", isStaff: true, content: tt("Discord-Nutzer {0} {1} ({2})", input.discordId, input.mode === "add" ? tt("hinzugefügt") : "entfernt", user.username) },
      });
      await recordEvent(
        {
          type: input.mode === "add" ? "ticket_user_added" : "ticket_user_removed", category: "tickets", module: "Tickets", actor: ticketActorOf(user), source: "WEB", report: false,
          summary: tt("{0}: Teilnehmer {1}", ticketNo(t.number), input.mode === "add" ? tt("hinzugefügt") : "entfernt"),
          audit: { action: input.mode, entityType: "Ticket", entityId: t.id, newValue: { discordId: input.discordId } },
        },
        tx,
      );
    });
    if (t.discordChannelId) await enqueueDiscord("ticket.participant", { ticketId: t.id, discordId: input.discordId, mode: input.mode }, `ticket-part:${t.id}:${input.discordId}:${input.mode}:${Date.now()}`);
    return { ok: true, message: input.mode === "add" ? tt("Nutzer hinzugefügt.") : tt("Nutzer entfernt.") };
  },
);

export const requestTranscript = secureAction("tickets.view", z.object({ ticketId: z.string() }), async ({ ticketId }, user) => {
  const t = await db.ticket.findUnique({ where: { id: ticketId }, select: { id: true, number: true, discordChannelId: true } });
  if (!t) throw new ActionError(tt("Ticket nicht gefunden."));
  if (!t.discordChannelId) throw new ActionError(tt("Dieses Ticket hat keinen Discord-Kanal – das Transcript kann direkt heruntergeladen werden."));
  await enqueueDiscord("ticket.transcript", { ticketId: t.id, requestedBy: user.username }, `ticket-transcript:${t.id}:${Math.floor(Date.now() / 60_000)}`);
  return { ok: true, message: tt("Transcript wird im Discord-Log-Kanal gepostet.") };
});

export const deleteTicket = secureAction("tickets.delete", z.object({ ticketId: z.string(), confirm: z.enum(["LÖSCHEN", "DELETE"], { message: "Bitte LÖSCHEN eingeben" }) }), async ({ ticketId }, user) => {
  const t = await db.ticket.findUnique({ where: { id: ticketId }, include: { messages: { include: { attachments: true } } } });
  if (!t) throw new ActionError(tt("Ticket nicht gefunden."));
  const files = t.messages.flatMap((m) => m.attachments.map((a) => a.storagePath)).filter((p): p is string => !!p);
  await db.$transaction(async (tx) => {
    await tx.ticket.delete({ where: { id: t.id } });
    await recordEvent(
      {
        type: "ticket_deleted", category: "tickets", module: "Tickets", actor: ticketActorOf(user), source: "WEB", severity: "WARNING",
        summary: tt("Ticket {0} endgültig gelöscht", ticketNo(t.number)), fields: [{ name: "Ticket", value: ticketNo(t.number) }],
        audit: { action: "delete", entityType: "Ticket", entityId: t.id, oldValue: { number: t.number, subject: t.subject, status: t.status } },
      },
      tx,
    );
  });
  await Promise.all(files.map((p) => deleteStoredFile(p).catch(() => undefined)));
  if (t.discordChannelId) await enqueueDiscord("ticket.delete_channel", { channelId: t.discordChannelId, number: t.number }, `ticket-del:${t.id}`);
  redirect("/tickets");
});

export const discardDraftAttachment = secureAction("tickets.reply", z.object({ id: z.string() }), async ({ id }, user) => {
  const a = await db.attachment.findUnique({ where: { id } });
  if (!a || a.uploadedById !== user.id || a.ticketMessageId || a.taskId || a.documentId) throw new ActionError(tt("Anhang nicht gefunden."));
  await db.attachment.delete({ where: { id } });
  if (a.storagePath) await deleteStoredFile(a.storagePath).catch(() => undefined);
  return { ok: true };
});

// ── Antwortvorlagen ─────────────────────────────────────────────
export const saveTemplate = secureAction(
  "tickets.edit",
  z.object({
    id: z.string().optional(),
    name: z.string().trim().min(2, "Name zu kurz").max(100),
    content: z.string().trim().min(1, "Text fehlt").max(4000),
    categoryId: z.string().optional(),
    position: z.coerce.number().int().min(0).max(999).default(0),
  }),
  async (input, user) => {
    const data = { name: input.name, content: input.content, categoryId: input.categoryId || null, position: input.position };
    if (data.categoryId && !(await db.ticketCategory.findUnique({ where: { id: data.categoryId } }))) throw new ActionError(tt("Kategorie nicht gefunden."));
    const tpl = input.id
      ? await db.ticketTemplate.update({ where: { id: input.id }, data }).catch(() => { throw new ActionError(tt("Vorlage nicht gefunden.")); })
      : await db.ticketTemplate.create({ data });
    await recordEvent({
      type: input.id ? "ticket_template_updated" : "ticket_template_created", category: "tickets", module: "Tickets", actor: ticketActorOf(user), source: "WEB", report: false,
      summary: tt("Antwortvorlage „{0}“ {1}", tpl.name, input.id ? tt("geändert") : "angelegt"),
      audit: { action: input.id ? "update" : "create", entityType: "TicketTemplate", entityId: tpl.id, newValue: { name: tpl.name } },
    });
    return { ok: true, message: input.id ? tt("Vorlage gespeichert.") : tt("Vorlage angelegt.") };
  },
);

export const deleteTemplate = secureAction("tickets.edit", z.object({ id: z.string() }), async ({ id }, user) => {
  const tpl = await db.ticketTemplate.findUnique({ where: { id } });
  if (!tpl) throw new ActionError(tt("Vorlage nicht gefunden."));
  await db.ticketTemplate.delete({ where: { id } });
  await recordEvent({
    type: "ticket_template_deleted", category: "tickets", module: "Tickets", actor: ticketActorOf(user), source: "WEB", report: false,
    summary: tt("Antwortvorlage „{0}“ gelöscht", tpl.name), audit: { action: "delete", entityType: "TicketTemplate", entityId: id, oldValue: { name: tpl.name } },
  });
  return { ok: true, message: tt("Vorlage gelöscht.") };
});

// ── Tebex-ID des Ticket-Erstellers (gilt für alle Tickets dieses Discord-Nutzers) ──
export const setTebexId = secureAction(
  "tickets.reply",
  z.object({ ticketId: z.string(), tebexId: z.string().trim().max(100).refine((v) => v === "" || TEBEX_ID_RE.test(v), "Ungültige Tebex-ID (nur Buchstaben, Ziffern und . _ @ : + -)") }),
  async ({ ticketId, tebexId }, user) => {
    const t = await db.ticket.findUnique({ where: { id: ticketId }, select: { id: true, number: true, creatorDiscordId: true } });
    if (!t) throw new ActionError(tt("Ticket nicht gefunden."));
    if (!t.creatorDiscordId) throw new ActionError(tt("Dieses Ticket hat keinen Discord-Ersteller – die Tebex-ID wird pro Discord-Nutzer gespeichert."));
    const old = await db.ticketCustomer.findUnique({ where: { discordId: t.creatorDiscordId } });
    const value = tebexId || null;
    if ((old?.tebexId ?? null) === value) return { ok: true, message: tt("Keine Änderung.") };
    await db.$transaction(async (tx) => {
      await tx.ticketCustomer.upsert({ where: { discordId: t.creatorDiscordId! }, create: { discordId: t.creatorDiscordId!, tebexId: value, updatedById: user.id }, update: { tebexId: value, updatedById: user.id } });
      await recordEvent(
        {
          type: "ticket_tebex_set", category: "tickets", module: "Tickets", actor: ticketActorOf(user), source: "WEB", report: false,
          summary: `${ticketNo(t.number)}: Tebex-ID ${value ? "hinterlegt" : "entfernt"}`,
          audit: { action: "update", entityType: "TicketCustomer", entityId: t.creatorDiscordId!, oldValue: { tebexId: old?.tebexId ?? null }, newValue: { tebexId: value } },
        },
        tx,
      );
    });
    return { ok: true, message: value ? tt("Tebex-ID gespeichert.") : tt("Tebex-ID entfernt.") };
  },
);

// ───────────── Umbenennen ─────────────

export const renameTicketAction = secureAction(
  "tickets.edit",
  z.object({ ticketId: z.string(), subject: z.string().trim().min(3, "Betreff zu kurz").max(200, "Höchstens 200 Zeichen") }),
  async ({ ticketId, subject }, user) => {
    const t = await db.ticket.findUnique({ where: { id: ticketId }, select: { id: true, number: true, subject: true, discordChannelId: true, status: true } });
    if (!t) throw new ActionError(tt("Ticket nicht gefunden."));
    if (t.status === "ARCHIVED") throw new ActionError(tt("Archivierte Tickets können nicht umbenannt werden."));
    if (t.subject === subject) return { ok: true };
    await db.$transaction(async (tx) => {
      await tx.ticket.update({ where: { id: t.id }, data: { subject } });
      await tx.ticketMessage.create({ data: { ticketId: t.id, source: "SYSTEM", authorName: "System", isStaff: true, syncStatus: "NOT_REQUIRED", content: tt("Betreff geändert: „{0}“ → „{1}“ ({2})", t.subject, subject, user.username) } });
      await recordEvent({
        type: "ticket_renamed", category: "tickets", module: "Tickets", actor: ticketActorOf(user), source: "WEB", report: false,
        summary: `${ticketNo(t.number)} umbenannt`, audit: { action: "rename", entityType: "Ticket", entityId: t.id, oldValue: { subject: t.subject }, newValue: { subject } },
      }, tx);
    });
    if (t.discordChannelId) await enqueueDiscord("ticket.rename", { ticketId: t.id, by: user.username }, `ticket-rename:${t.id}:${Date.now()}`);
    return { ok: true, message: tt("Ticket umbenannt.") };
  },
);

// ───────────── Eskalation & Rollen-Zugriff ─────────────

async function escalationLevels() {
  const s = await db.discordSettings.findUnique({ where: { id: "default" }, select: { ticketEscalation: true } });
  return parseEscalation(s?.ticketEscalation);
}

export const escalateTicket = secureAction(
  ["tickets.reply", "tickets.edit"],
  z.object({ ticketId: z.string(), level: z.coerce.number().int().min(1).max(5), note: z.string().trim().max(300).optional() }),
  async ({ ticketId, level, note }, user) => {
    const t = await db.ticket.findUnique({ where: { id: ticketId } });
    if (!t) throw new ActionError(tt("Ticket nicht gefunden."));
    if (t.status === "CLOSED" || t.status === "ARCHIVED") throw new ActionError(tt("Geschlossene Tickets können nicht eskaliert werden."));
    const levels = await escalationLevels();
    const stage = levels[level - 1];
    if (!stage) throw new ActionError(tt("Diese Eskalationsstufe gibt es nicht – bitte unter Bot-Einstellungen → Ticket-Panel anlegen."));
    if (level <= t.escalationLevel) throw new ActionError(tt("Das Ticket ist bereits auf dieser oder einer höheren Stufe."));
    const roleIds = [...new Set([...(t.extraRoleIds as string[]), ...stage.roleIds])];
    await db.$transaction(async (tx) => {
      await tx.ticket.update({ where: { id: t.id }, data: { escalationLevel: level, extraRoleIds: roleIds } });
      await tx.ticketMessage.create({ data: { ticketId: t.id, source: "SYSTEM", authorName: "System", isStaff: true, syncStatus: "NOT_REQUIRED", content: tt("⬆️ Eskaliert an Stufe {0} „{1}“ ({2}){3}", level, stage.name, user.username, note ? `: ${note}` : "") } });
      await recordEvent({
        type: "ticket_escalated", category: "tickets", module: "Tickets", actor: ticketActorOf(user), source: "WEB", severity: "WARNING", report: false,
        summary: tt("{0} eskaliert an „{1}“", ticketNo(t.number), stage.name), audit: { action: "escalate", entityType: "Ticket", entityId: t.id, oldValue: { level: t.escalationLevel }, newValue: { level, roleIds: stage.roleIds } },
      }, tx);
      if (t.assigneeId && t.assigneeId !== user.id) await notifyUsers([t.assigneeId], { type: "ticket", title: tt("{0} eskaliert an {1}", ticketNo(t.number), stage.name), body: note, link: `/tickets/${t.number}` }, tx);
    });
    if (t.discordChannelId) await enqueueDiscord("ticket.escalated", { ticketId: t.id, level, name: stage.name, roleIds: stage.roleIds, by: user.username, note: note ?? null }, `ticket-esc:${t.id}:${level}:${Date.now()}`);
    return { ok: true, message: stage.roleIds.length ? tt("Eskaliert an „{0}“ – die Rollen haben jetzt Zugriff.", stage.name) : tt("Eskaliert an „{0}“ (diese Stufe hat noch keine Rollen).", stage.name) };
  },
);

/** Eskalation zurücknehmen: Stufe 0, Rollen aller Eskalationsstufen verlieren den Zugriff */
export const resetEscalation = secureAction("tickets.edit", z.object({ ticketId: z.string() }), async ({ ticketId }, user) => {
  const t = await db.ticket.findUnique({ where: { id: ticketId } });
  if (!t) throw new ActionError(tt("Ticket nicht gefunden."));
  const escRoles = new Set((await escalationLevels()).flatMap((l) => l.roleIds));
  const current = t.extraRoleIds as string[];
  const removed = current.filter((r) => escRoles.has(r));
  await db.$transaction(async (tx) => {
    await tx.ticket.update({ where: { id: t.id }, data: { escalationLevel: 0, extraRoleIds: current.filter((r) => !escRoles.has(r)) } });
    await tx.ticketMessage.create({ data: { ticketId: t.id, source: "SYSTEM", authorName: "System", isStaff: true, syncStatus: "NOT_REQUIRED", content: tt("⬇️ Eskalation zurückgenommen ({0})", user.username) } });
    await recordEvent({ type: "ticket_deescalated", category: "tickets", module: "Tickets", actor: ticketActorOf(user), source: "WEB", report: false, summary: tt("{0}: Eskalation zurückgenommen", ticketNo(t.number)), audit: { action: "deescalate", entityType: "Ticket", entityId: t.id, oldValue: { level: t.escalationLevel, roleIds: removed } } }, tx);
  });
  if (t.discordChannelId) for (const roleId of removed) await enqueueDiscord("ticket.role_access", { ticketId: t.id, roleId, mode: "remove" }, `ticket-role:${t.id}:${roleId}:remove:${Date.now()}`);
  return { ok: true, message: removed.length ? tt("Eskalation zurückgenommen – {0} Rolle(n) entfernt.", removed.length) : tt("Eskalation zurückgenommen.") };
});

/** Einzelne Rolle aus dem Ticket entfernen */
export const removeTicketRole = secureAction("tickets.edit", z.object({ ticketId: z.string(), roleId: z.string().regex(/^\d{17,20}$/) }), async ({ ticketId, roleId }, user) => {
  const t = await db.ticket.findUnique({ where: { id: ticketId } });
  if (!t) throw new ActionError(tt("Ticket nicht gefunden."));
  const current = t.extraRoleIds as string[];
  if (!current.includes(roleId)) return { ok: true };
  const rest = current.filter((r) => r !== roleId);
  await db.$transaction(async (tx) => {
    await tx.ticket.update({ where: { id: t.id }, data: { extraRoleIds: rest, ...(rest.length === 0 ? { escalationLevel: 0 } : {}) } });
    await tx.ticketMessage.create({ data: { ticketId: t.id, source: "SYSTEM", authorName: "System", isStaff: true, syncStatus: "NOT_REQUIRED", content: tt("Rollen-Zugriff entfernt ({0})", user.username) } });
    await recordEvent({ type: "ticket_role_removed", category: "tickets", module: "Tickets", actor: ticketActorOf(user), source: "WEB", report: false, summary: tt("{0}: Rolle entfernt", ticketNo(t.number)), audit: { action: "role_remove", entityType: "Ticket", entityId: t.id, oldValue: { roleId } } }, tx);
  });
  if (t.discordChannelId) await enqueueDiscord("ticket.role_access", { ticketId: t.id, roleId, mode: "remove" }, `ticket-role:${t.id}:${roleId}:remove:${Date.now()}`);
  return { ok: true, message: tt("Rolle entfernt.") };
});
