import type { Metadata } from "next";
import { t as tt } from "@/lib/i18n";
import { visibleEventsWhere } from "@/lib/server/queries";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { hasPerm, requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { StatusPill } from "@/components/common/page";
import { LiveRefresh } from "@/components/shell/live-refresh";
import { LABELS, ticketName, ticketNo } from "@/lib/format";
import type { PageArgs } from "@/lib/types";
import { TicketTitle, TicketView, type ThreadMessage } from "../ticket-client";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { parseEscalation } from "@/lib/ticket-escalation";

export async function generateMetadata({ params }: PageArgs<{ number: string }>): Promise<Metadata> {
  const { number } = await params;
  return { title: `Ticket #${number}` };
}

export default async function TicketDetailPage({ params }: PageArgs<{ number: string }>) {
  const user = await requirePermission("tickets.view");
  const { number } = await params;
  const n = Number(number);
  if (!Number.isInteger(n) || n < 1) notFound();

  const ticket = await db.ticket.findUnique({
    where: { number: n },
    include: {
      category: true, assignee: true, closedBy: true,
      messages: { where: { deletedAt: null }, orderBy: { createdAt: "asc" }, include: { attachments: true, authorUser: { select: { id: true, avatarPath: true, username: true } }, replyTo: { select: { id: true, authorName: true, isStaff: true, content: true, deletedAt: true, authorUser: { select: { username: true } } } } } },
      notes: { orderBy: { createdAt: "desc" }, include: { author: true } },
      assignments: { orderBy: { createdAt: "desc" }, take: 10, include: { assignee: true, assignedBy: true } },
    },
  });
  if (!ticket) notFound();

  const canCalendar = hasPerm(user, "calendar.view");
  const now = new Date();
  const [categories, staff, drafts, templates, customer, events] = await Promise.all([
    db.ticketCategory.findMany({ orderBy: { position: "asc" } }),
    db.user.findMany({ where: { status: "ACTIVE", role: { OR: [{ position: { gte: 1000 } }, { permissions: { some: { permissionKey: "tickets.reply" } } }] } }, orderBy: { username: "asc" } }),
    db.attachment.findMany({ where: { uploadedById: user.id, ticketMessageId: null, taskId: null, documentId: null }, orderBy: { createdAt: "asc" } }),
    db.ticketTemplate.findMany({ orderBy: [{ position: "asc" }, { name: "asc" }], select: { id: true, name: true, content: true, categoryId: true } }),
    ticket.creatorDiscordId ? db.ticketCustomer.findUnique({ where: { discordId: ticket.creatorDiscordId } }) : null,
    canCalendar
      ? db.calendarEvent.findMany({
          where: { AND: [{ ticketId: ticket.id }, visibleEventsWhere(user.id)] },
          orderBy: { startAt: "asc" }, take: 20, select: { id: true, title: true, startAt: true, endAt: true, allDay: true, visibility: true, ticketRsvp: true },
        })
      : [],
  ]);

  const messages: ThreadMessage[] = ticket.messages.map((m) => ({
    // Team: immer nur der Benutzername aus dem Konto (nie Klarname, auch nicht aus Altdaten)
    id: m.id, content: m.content, source: m.source, isStaff: m.isStaff, authorName: m.isStaff && m.authorUser ? m.authorUser.username : m.authorName, createdAt: m.createdAt.toISOString(),
    authorUserId: m.authorUser?.id ?? null, hasAvatar: !!m.authorUser?.avatarPath, avatarUrl: m.authorAvatarUrl,
    syncStatus: m.syncStatus, syncError: m.syncError, authorDiscordId: m.authorDiscordId,
    replyTo: m.replyTo ? { id: m.replyTo.id, authorName: m.replyTo.isStaff && m.replyTo.authorUser ? m.replyTo.authorUser.username : m.replyTo.authorName, content: m.replyTo.deletedAt ? "" : m.replyTo.content.slice(0, 160), deleted: !!m.replyTo.deletedAt } : null,
    attachments: m.attachments.map((a) => ({ id: a.id, filename: a.filename, size: a.size, mimeType: a.mimeType })),
  }));

  const guild = await loadGuildCache();
  const escLevels = parseEscalation(guild.settings?.ticketEscalation);
  const escRoleIds = new Set(escLevels.flatMap((l) => l.roleIds));
  const roleById = new Map(guild.roles.map((r) => [r.id, r]));
  const escalation = {
    level: ticket.escalationLevel,
    levels: escLevels.map((l) => ({ name: l.name })),
    roles: (ticket.extraRoleIds as string[]).map((id) => ({ id, name: roleById.get(id)?.name ?? id, color: roleById.get(id)?.color ?? null, escalation: escRoleIds.has(id) })),
  };

  return (
    <>
      <LiveRefresh intervalMs={8_000} />
      <div className="mb-6">
        <Link href="/tickets" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> {tt("Alle Tickets")}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <span className="nx-num text-sm text-muted-foreground">{ticketNo(ticket.number)}</span>
          <TicketTitle ticketId={ticket.id} subject={ticket.subject} canEdit={hasPerm(user, "tickets.edit") && ticket.status !== "ARCHIVED"} />
          <StatusPill status={ticket.status} label={LABELS.ticketStatus[ticket.status]} />
          <StatusPill status={ticket.priority} label={LABELS.priority[ticket.priority]} />
        </div>
      </div>

      <TicketView
        ticket={{
          id: ticket.id, number: ticket.number, status: ticket.status, priority: ticket.priority, categoryId: ticket.categoryId,
          categoryLabel: `${ticket.category.emoji ?? ""} ${ticket.category.label}`.trim(), source: ticket.source, creatorName: ticket.creatorName,
          creatorDiscordId: ticket.creatorDiscordId, extraDiscordIds: ticket.extraDiscordIds, discordChannelId: ticket.discordChannelId,
          assignee: ticket.assignee ? { id: ticket.assignee.id, name: ticketName(ticket.assignee) } : null,
          createdAt: ticket.createdAt.toISOString(), closedAt: ticket.closedAt?.toISOString() ?? null,
          closedBy: ticket.closedBy ? ticketName(ticket.closedBy) : null, closeReason: ticket.closeReason,
          tebexId: customer?.tebexId ?? null,
        }}
        templates={[...templates.filter((t) => t.categoryId === ticket.categoryId), ...templates.filter((t) => t.categoryId !== ticket.categoryId)].map((t) => ({ id: t.id, name: t.name, content: t.content, forCategory: t.categoryId === ticket.categoryId }))}
        selfName={user.username}
        canManageTemplates={hasPerm(user, "tickets.edit")}
        messages={messages}
        notes={ticket.notes.map((n) => ({ id: n.id, content: n.content, createdAt: n.createdAt.toISOString(), author: n.author ? ticketName(n.author) : tt("Unbekannt"), canDelete: n.authorId === user.id || hasPerm(user, "tickets.edit") }))}
        history={ticket.assignments.map((a) => ({ id: a.id, createdAt: a.createdAt.toISOString(), assignee: a.assignee ? ticketName(a.assignee) : "niemand", by: a.assignedBy ? ticketName(a.assignedBy) : "Discord", source: a.source }))}
        drafts={drafts.map((a) => ({ id: a.id, filename: a.filename, size: a.size, mimeType: a.mimeType }))}
        categories={categories.map((c) => ({ id: c.id, label: c.label }))}
        staff={staff.map((u) => ({ id: u.id, name: ticketName(u) }))}
        selfId={user.id}
        events={canCalendar ? events.map((e) => ({ id: e.id, title: e.title, startAt: e.startAt.toISOString(), endAt: e.endAt.toISOString(), allDay: e.allDay, personal: e.visibility === "PRIVATE", past: e.endAt < now, rsvp: e.ticketRsvp })) : null}
        canPlan={hasPerm(user, "calendar.create")}
        escalation={escalation}
        perms={{ reply: hasPerm(user, "tickets.reply"), edit: hasPerm(user, "tickets.edit"), close: hasPerm(user, "tickets.close"), del: hasPerm(user, "tickets.delete") }}
      />
    </>
  );
}
