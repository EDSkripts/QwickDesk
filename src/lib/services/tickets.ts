import type { Priority, Source, TicketStatus } from "@/generated/prisma/client";
import { t as tt, intlLocale, getLocale } from "@/lib/i18n";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/server/db";
import { recordEvent, type Actor } from "@/lib/server/events";
import { enqueueDiscord, notifyPermission, notifyUsers } from "@/lib/server/notify";
import { LABELS, ticketName, ticketNo } from "@/lib/format";

/**
 * Ticket-Service – gemeinsame Geschäftslogik für Web-Dashboard UND Discord-Bot.
 *
 * Synchronisationsregeln (verhindern Duplikate und Endlosschleifen):
 *  1. Die Datenbank ist die einzige Quelle der Wahrheit.
 *  2. Änderungen mit source=WEB erzeugen einen DiscordOutbox-Auftrag; der Bot spiegelt sie nach Discord.
 *  3. Änderungen mit source=DISCORD wurden in Discord bereits ausgeführt → kein Outbox-Auftrag.
 *  4. Jede Discord-Nachricht wird über ihre eindeutige discordMessageId gespeichert (UNIQUE) → idempotent.
 *  5. Der Bot ignoriert eigene Nachrichten (author = Bot), daher werden gespiegelte Web-Nachrichten nie zurückgespiegelt.
 */

export const OPEN_STATUSES: TicketStatus[] = ["OPEN", "IN_PROGRESS", "WAITING"];

export class TicketError extends Error {}

export async function createTicket(input: {
  categoryId: string; subject: string; description?: string | null; priority?: Priority; creatorDiscordId?: string | null; creatorName: string;
  creatorUserId?: string | null; source: Source; actor: Actor; discordChannelId?: string | null;
}) {
  const category = await db.ticketCategory.findUnique({ where: { id: input.categoryId } });
  if (!category || !category.active) throw new TicketError(tt("Ticketkategorie nicht verfügbar."));

  const ticket = await db.$transaction(async (tx) => {
    const t = await tx.ticket.create({
      data: {
        categoryId: category.id, subject: input.subject.slice(0, 200), description: input.description?.slice(0, 4000) ?? null, priority: input.priority ?? "NORMAL",
        source: input.source, creatorDiscordId: input.creatorDiscordId ?? null, creatorName: input.creatorName.slice(0, 100), creatorUserId: input.creatorUserId ?? null,
        discordChannelId: input.discordChannelId ?? null,
      },
    });
    if (input.description) {
      await tx.ticketMessage.create({
        data: {
          ticketId: t.id, source: input.source, authorDiscordId: input.creatorDiscordId ?? null, authorUserId: input.creatorUserId ?? null,
          authorName: input.creatorName, content: input.description.slice(0, 4000), syncStatus: "NOT_REQUIRED",
        },
      });
    }
    await recordEvent(
      {
        type: "ticket_created", category: "tickets", module: "Tickets", actor: input.actor, source: input.source,
        summary: tt("Neues Ticket {0}: {1}", ticketNo(t.number), t.subject),
        fields: [{ name: "Ticket", value: ticketNo(t.number) }, { name: tt("Kategorie"), value: category.label }, { name: tt("Ersteller"), value: input.creatorName }],
        audit: { action: "create", entityType: "Ticket", entityId: t.id, newValue: { number: t.number, subject: t.subject, category: category.label } },
      },
      tx,
    );
    await notifyPermission("tickets.view", { type: "ticket", title: tt("Neues Ticket {0}", ticketNo(t.number)), body: `${category.label}: ${t.subject}`, link: `/tickets/${t.number}` }, input.actor.id, tx);
    return t;
  });

  // Web-erstelltes Ticket für einen Discord-Nutzer → Bot legt den Kanal an
  if (input.source === "WEB" && !input.discordChannelId && input.creatorDiscordId) {
    await enqueueDiscord("ticket.create_channel", { ticketId: ticket.id }, `ticket-channel:${ticket.id}`);
  }
  return ticket;
}

export async function addTicketMessage(input: {
  ticketId: string; content: string; source: Source; authorName: string; authorUserId?: string | null; authorDiscordId?: string | null;
  authorAvatarUrl?: string | null; isStaff: boolean; discordMessageId?: string | null; attachmentIds?: string[]; replyToId?: string | null;
  externalAttachments?: { filename: string; url: string; size: number; mimeType: string; storagePath?: string | null }[];
}) {
  const ticket = await db.ticket.findUnique({ where: { id: input.ticketId } });
  if (!ticket) throw new TicketError(tt("Ticket nicht gefunden."));
  if (ticket.status === "ARCHIVED") throw new TicketError(tt("Archivierte Tickets können nicht beantwortet werden."));
  let replyToId: string | null = null;
  if (input.replyToId) {
    const parent = await db.ticketMessage.findUnique({ where: { id: input.replyToId }, select: { ticketId: true, source: true, deletedAt: true } });
    const valid = !!parent && parent.ticketId === ticket.id && parent.source !== "SYSTEM" && !parent.deletedAt;
    // Aus Discord eingehende Nachrichten nie verwerfen – nur die Verknüpfung entfällt.
    if (!valid && input.source === "WEB") throw new TicketError(tt("Die Nachricht, auf die geantwortet wird, existiert nicht mehr."));
    if (valid) replyToId = input.replyToId;
  }

  try {
    const msg = await db.$transaction(async (tx) => {
      const m = await tx.ticketMessage.create({
        data: {
          ticketId: ticket.id, source: input.source, content: input.content.slice(0, 4000), authorName: input.authorName.slice(0, 100),
          authorUserId: input.authorUserId ?? null, authorDiscordId: input.authorDiscordId ?? null, authorAvatarUrl: input.authorAvatarUrl ?? null,
          isStaff: input.isStaff, discordMessageId: input.discordMessageId ?? null, replyToId,
          syncStatus: input.source === "WEB" && ticket.discordChannelId ? "PENDING" : input.source === "DISCORD" ? "SYNCED" : "NOT_REQUIRED",
          ...(input.externalAttachments?.length
            ? { attachments: { create: input.externalAttachments.map((a) => ({ filename: a.filename.slice(0, 160), externalUrl: a.url, storagePath: a.storagePath ?? null, size: a.size, mimeType: a.mimeType })) } }
            : {}),
        },
      });
      if (input.attachmentIds?.length) {
        await tx.attachment.updateMany({ where: { id: { in: input.attachmentIds }, uploadedById: input.authorUserId ?? "__none__", ticketMessageId: null, taskId: null, documentId: null }, data: { ticketMessageId: m.id } });
      }
      // Status-Automatik: Team antwortet → „Wartet“, Ersteller antwortet → „In Bearbeitung“
      const next: TicketStatus | null = input.isStaff
        ? ticket.status === "OPEN" || ticket.status === "IN_PROGRESS" ? "WAITING" : null
        : ticket.status === "WAITING" ? "IN_PROGRESS" : null;
      await tx.ticket.update({ where: { id: ticket.id }, data: { updatedAt: new Date(), ...(next && ticket.status !== "CLOSED" ? { status: next } : {}) } });
      if (!input.isStaff && ticket.assigneeId) {
        await notifyUsers([ticket.assigneeId], { type: "ticket", title: tt("Neue Antwort in {0}", ticketNo(ticket.number)), body: input.content.slice(0, 140), link: `/tickets/${ticket.number}` }, tx);
      }
      return m;
    });
    if (msg.syncStatus === "PENDING") await enqueueDiscord("ticket.message", { messageId: msg.id }, `ticket-msg:${msg.id}`);
    return { message: msg, duplicate: false };
  } catch (e) {
    // Doppelte Discord-Nachricht (Retry/Reconnect) → idempotent ignorieren
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && input.discordMessageId) {
      const existing = await db.ticketMessage.findUnique({ where: { discordMessageId: input.discordMessageId } });
      return { message: existing!, duplicate: true };
    }
    throw e;
  }
}

export async function setTicketStatus(input: { ticketId: string; status: TicketStatus; actor: Actor; source: Source; reason?: string | null }) {
  const t = await db.ticket.findUnique({ where: { id: input.ticketId }, include: { category: true } });
  if (!t) throw new TicketError(tt("Ticket nicht gefunden."));
  if (t.status === input.status) return t;
  const closing = input.status === "CLOSED";
  const reopening = (t.status === "CLOSED" || t.status === "ARCHIVED") && OPEN_STATUSES.includes(input.status);
  const archiving = input.status === "ARCHIVED";

  const updated = await db.$transaction(async (tx) => {
    const u = await tx.ticket.update({
      where: { id: t.id },
      data: {
        status: input.status,
        ...(closing ? { closedAt: new Date(), closedById: input.actor.id ?? null, closeReason: input.reason ?? null } : {}),
        ...(reopening ? { closedAt: null, closedById: null, closeReason: null, archivedAt: null } : {}),
        ...(archiving ? { archivedAt: new Date(), closedAt: t.closedAt ?? new Date() } : {}),
      },
    });
    await tx.ticketMessage.create({
      data: {
        ticketId: t.id, source: "SYSTEM", authorName: "System", isStaff: true, syncStatus: "NOT_REQUIRED",
        content: closing ? tt("Ticket geschlossen von {0}{1}", input.actor.label, input.reason ? ` – ${input.reason}` : "")
          : reopening ? tt("Ticket wieder geöffnet von {0}", input.actor.label)
            : archiving ? tt("Ticket archiviert von {0}", input.actor.label)
              : tt("Status geändert: {0} → {1} ({2})", LABELS.ticketStatus[t.status], LABELS.ticketStatus[input.status], input.actor.label),
      },
    });
    await recordEvent(
      {
        type: closing ? "ticket_closed" : reopening ? "ticket_reopened" : archiving ? "ticket_archived" : "ticket_status",
        category: "tickets", module: "Tickets", actor: input.actor, source: input.source,
        severity: closing ? "SUCCESS" : "INFO",
        summary: `${ticketNo(t.number)} ${closing ? tt("geschlossen") : reopening ? tt("wieder geöffnet") : archiving ? tt("archiviert") : `→ ${LABELS.ticketStatus[input.status]}`}: ${t.subject}`,
        fields: [{ name: "Ticket", value: ticketNo(t.number) }, { name: tt("Mitarbeiter"), value: input.actor.label }, { name: "Status", value: LABELS.ticketStatus[input.status] }],
        report: closing || reopening || archiving,
        audit: { action: "status", entityType: "Ticket", entityId: t.id, oldValue: { status: t.status }, newValue: { status: input.status, reason: input.reason } },
      },
      tx,
    );
    if (t.assigneeId && t.assigneeId !== input.actor.id) {
      await notifyUsers([t.assigneeId], { type: "ticket", title: `${ticketNo(t.number)}: ${LABELS.ticketStatus[input.status]}`, link: `/tickets/${t.number}` }, tx);
    }
    return u;
  });

  if (input.source !== "DISCORD" && t.discordChannelId) {
    await enqueueDiscord("ticket.status", { ticketId: t.id, status: input.status, actor: input.actor.label, reason: input.reason ?? null }, `ticket-status:${t.id}:${input.status}:${Date.now()}`);
  }
  return updated;
}

export async function assignTicket(input: { ticketId: string; assigneeId: string | null; actor: Actor; source: Source }) {
  const t = await db.ticket.findUnique({ where: { id: input.ticketId } });
  if (!t) throw new TicketError(tt("Ticket nicht gefunden."));
  if (t.assigneeId === input.assigneeId) return t;
  const assignee = input.assigneeId ? await db.user.findUnique({ where: { id: input.assigneeId } }) : null;
  if (input.assigneeId && (!assignee || assignee.status !== "ACTIVE")) throw new TicketError(tt("Mitarbeiter nicht gefunden oder inaktiv."));
  const claim = !!input.actor.id && input.actor.id === input.assigneeId;
  const name = assignee ? ticketName(assignee) : "niemand";

  const updated = await db.$transaction(async (tx) => {
    const u = await tx.ticket.update({ where: { id: t.id }, data: { assigneeId: input.assigneeId, ...(t.status === "OPEN" && input.assigneeId ? { status: "IN_PROGRESS" } : {}) } });
    await tx.ticketAssignment.create({ data: { ticketId: t.id, assigneeId: input.assigneeId, assignedById: input.actor.id ?? null, source: input.source } });
    await tx.ticketMessage.create({
      data: { ticketId: t.id, source: "SYSTEM", authorName: "System", isStaff: true, syncStatus: "NOT_REQUIRED", content: claim ? tt("{0} hat das Ticket übernommen", name) : tt("Ticket zugewiesen an {0} (durch {1})", name, input.actor.label) },
    });
    await recordEvent(
      {
        type: claim ? "ticket_claimed" : "ticket_assigned", category: "tickets", module: "Tickets", actor: input.actor, source: input.source,
        summary: claim ? tt("{0} übernommen von {1}", ticketNo(t.number), name) : tt("{0} zugewiesen an {1}", ticketNo(t.number), name),
        fields: [{ name: "Ticket", value: ticketNo(t.number) }, { name: tt("Mitarbeiter"), value: name }],
        audit: { action: "assign", entityType: "Ticket", entityId: t.id, targetUserId: input.assigneeId, oldValue: { assigneeId: t.assigneeId }, newValue: { assigneeId: input.assigneeId } },
      },
      tx,
    );
    if (input.assigneeId && !claim) {
      await notifyUsers([input.assigneeId], { type: "ticket", title: tt("Dir wurde {0} zugewiesen", ticketNo(t.number)), body: t.subject, link: `/tickets/${t.number}` }, tx);
    }
    return u;
  });
  if (input.source !== "DISCORD" && t.discordChannelId) {
    await enqueueDiscord("ticket.assigned", { ticketId: t.id, assignee: name, claim }, `ticket-assign:${t.id}:${input.assigneeId}:${Date.now()}`);
  }
  return updated;
}

export async function updateTicketMeta(input: { ticketId: string; priority?: Priority; categoryId?: string; actor: Actor; source: Source }) {
  const t = await db.ticket.findUnique({ where: { id: input.ticketId }, include: { category: true } });
  if (!t) throw new TicketError(tt("Ticket nicht gefunden."));
  const cat = input.categoryId && input.categoryId !== t.categoryId ? await db.ticketCategory.findUnique({ where: { id: input.categoryId } }) : null;
  const changes: string[] = [];
  if (input.priority && input.priority !== t.priority) changes.push(tt("Priorität {0} → {1}", LABELS.priority[t.priority], LABELS.priority[input.priority]));
  if (cat) changes.push(tt("Kategorie {0} → {1}", t.category.label, cat.label));
  if (!changes.length) return t;
  return db.$transaction(async (tx) => {
    const u = await tx.ticket.update({ where: { id: t.id }, data: { ...(input.priority ? { priority: input.priority } : {}), ...(cat ? { categoryId: cat.id } : {}) } });
    await tx.ticketMessage.create({ data: { ticketId: t.id, source: "SYSTEM", authorName: "System", isStaff: true, syncStatus: "NOT_REQUIRED", content: `${changes.join(", ")} (${input.actor.label})` } });
    await recordEvent(
      {
        type: "ticket_updated", category: "tickets", module: "Tickets", actor: input.actor, source: input.source, summary: `${ticketNo(t.number)}: ${changes.join(", ")}`, report: false,
        audit: { action: "update", entityType: "Ticket", entityId: t.id, oldValue: { priority: t.priority, category: t.category.label }, newValue: { priority: input.priority ?? t.priority, category: cat?.label ?? t.category.label } },
      },
      tx,
    );
    return u;
  });
}

export async function addTicketNote(input: { ticketId: string; content: string; actor: Actor }) {
  return db.$transaction(async (tx) => {
    const n = await tx.ticketNote.create({ data: { ticketId: input.ticketId, content: input.content.slice(0, 4000), authorId: input.actor.id ?? null } });
    await recordEvent({ type: "ticket_note", category: "tickets", module: "Tickets", actor: input.actor, source: "WEB", summary: tt("Interne Notiz zu Ticket hinzugefügt"), report: false, audit: { action: "note", entityType: "Ticket", entityId: input.ticketId } }, tx);
    return n;
  });
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Erzeugt ein eigenständiges HTML-Transcript (ohne interne Notizen). */
export async function buildTranscript(ticketId: string) {
  const t = await db.ticket.findUnique({
    where: { id: ticketId },
    include: { category: true, assignee: true, messages: { where: { deletedAt: null }, orderBy: { createdAt: "asc" }, include: { attachments: true, authorUser: { select: { username: true } } } } },
  });
  if (!t) throw new TicketError(tt("Ticket nicht gefunden."));
  const fmt = (d: Date) => new Intl.DateTimeFormat(intlLocale(), { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" }).format(d);
  const rows = t.messages
    .map((m) =>
      m.source === "SYSTEM"
        ? `<div class="sys">${esc(m.content)} · ${fmt(m.createdAt)}</div>`
        : `<div class="msg${m.isStaff ? " staff" : ""}"><div class="meta"><b>${esc(m.isStaff && m.authorUser ? m.authorUser.username : m.authorName)}</b>${m.isStaff ? ' <span class="tag">Team</span>' : ""} <span>${fmt(m.createdAt)} · ${m.source === "DISCORD" ? "Discord" : "Web"}</span></div><div class="body">${esc(m.content).replace(/\n/g, "<br>")}</div>${
            m.attachments.length ? `<div class="att">${m.attachments.map((a) => `📎 ${esc(a.filename)}`).join("<br>")}</div>` : ""
          }</div>`,
    )
    .join("\n");
  const html = `<!doctype html><html lang="${getLocale()}"><head><meta charset="utf-8"><title>Transcript ${ticketNo(t.number)}</title><style>
body{font-family:system-ui,sans-serif;background:#07090e;color:#eef1f6;margin:0;padding:32px}main{max-width:820px;margin:auto}
h1{font-size:22px;margin:0 0 4px}.sub{color:#8b95a7;font-size:13px;margin-bottom:24px}.msg{background:#0d121a;border:1px solid #1c2430;border-radius:12px;padding:12px 14px;margin:10px 0}
.staff{border-color:#555}.meta{font-size:12px;color:#8b95a7;margin-bottom:6px}.meta b{color:#eef1f6}.tag{background:#ffffff1a;color:#e6e6e6;border-radius:99px;padding:1px 7px}
.body{font-size:14px;line-height:1.5;white-space:normal}.sys{text-align:center;color:#6b7587;font-size:12px;margin:14px 0}.att{margin-top:8px;font-size:12px;color:#8b95a7}</style></head>
<body><main><h1>Ticket ${ticketNo(t.number)} – ${esc(t.subject)}</h1><div class="sub">${esc(t.category.label)} · ${tt("erstellt {0} von {1}", fmt(t.createdAt), esc(t.creatorName))} · Status: ${LABELS.ticketStatus[t.status]}${
    t.assignee ? tt(" · Bearbeiter: {0}", esc(ticketName(t.assignee))) : ""
  }</div>${rows}</main></body></html>`;
  return { html, filename: `transcript-${t.number}.html`, ticket: t };
}
