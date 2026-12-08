import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { hasPerm, requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { StatusPill } from "@/components/common/page";
import { LiveRefresh } from "@/components/shell/live-refresh";
import { LABELS, displayName, ticketNo } from "@/lib/format";
import type { PageArgs } from "@/lib/types";
import { TicketView, type ThreadMessage } from "../ticket-client";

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
      messages: { where: { deletedAt: null }, orderBy: { createdAt: "asc" }, include: { attachments: true, authorUser: { select: { id: true, avatarPath: true } } } },
      notes: { orderBy: { createdAt: "desc" }, include: { author: true } },
      assignments: { orderBy: { createdAt: "desc" }, take: 10, include: { assignee: true, assignedBy: true } },
    },
  });
  if (!ticket) notFound();

  const [categories, staff, drafts] = await Promise.all([
    db.ticketCategory.findMany({ orderBy: { position: "asc" } }),
    db.user.findMany({ where: { status: "ACTIVE", role: { OR: [{ position: { gte: 1000 } }, { permissions: { some: { permissionKey: "tickets.reply" } } }] } }, orderBy: { username: "asc" } }),
    db.attachment.findMany({ where: { uploadedById: user.id, ticketMessageId: null, taskId: null, documentId: null }, orderBy: { createdAt: "asc" } }),
  ]);

  const messages: ThreadMessage[] = ticket.messages.map((m) => ({
    id: m.id, content: m.content, source: m.source, isStaff: m.isStaff, authorName: m.authorName, createdAt: m.createdAt.toISOString(),
    authorUserId: m.authorUser?.id ?? null, hasAvatar: !!m.authorUser?.avatarPath, avatarUrl: m.authorAvatarUrl,
    syncStatus: m.syncStatus, syncError: m.syncError,
    attachments: m.attachments.map((a) => ({ id: a.id, filename: a.filename, size: a.size, mimeType: a.mimeType })),
  }));

  return (
    <>
      <LiveRefresh intervalMs={8_000} />
      <div className="mb-6">
        <Link href="/tickets" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Alle Tickets
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <span className="nx-num text-sm text-muted-foreground">{ticketNo(ticket.number)}</span>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{ticket.subject}</h1>
          <StatusPill status={ticket.status} label={LABELS.ticketStatus[ticket.status]} />
          <StatusPill status={ticket.priority} label={LABELS.priority[ticket.priority]} />
        </div>
      </div>

      <TicketView
        ticket={{
          id: ticket.id, number: ticket.number, status: ticket.status, priority: ticket.priority, categoryId: ticket.categoryId,
          categoryLabel: `${ticket.category.emoji ?? ""} ${ticket.category.label}`.trim(), source: ticket.source, creatorName: ticket.creatorName,
          creatorDiscordId: ticket.creatorDiscordId, extraDiscordIds: ticket.extraDiscordIds, discordChannelId: ticket.discordChannelId,
          assignee: ticket.assignee ? { id: ticket.assignee.id, name: displayName(ticket.assignee) } : null,
          createdAt: ticket.createdAt.toISOString(), closedAt: ticket.closedAt?.toISOString() ?? null,
          closedBy: ticket.closedBy ? displayName(ticket.closedBy) : null, closeReason: ticket.closeReason,
        }}
        messages={messages}
        notes={ticket.notes.map((n) => ({ id: n.id, content: n.content, createdAt: n.createdAt.toISOString(), author: n.author ? displayName(n.author) : "Unbekannt", canDelete: n.authorId === user.id || hasPerm(user, "tickets.edit") }))}
        history={ticket.assignments.map((a) => ({ id: a.id, createdAt: a.createdAt.toISOString(), assignee: a.assignee ? displayName(a.assignee) : "niemand", by: a.assignedBy ? displayName(a.assignedBy) : "Discord", source: a.source }))}
        drafts={drafts.map((a) => ({ id: a.id, filename: a.filename, size: a.size, mimeType: a.mimeType }))}
        categories={categories.map((c) => ({ id: c.id, label: c.label }))}
        staff={staff.map((u) => ({ id: u.id, name: displayName(u) }))}
        selfId={user.id}
        perms={{ reply: hasPerm(user, "tickets.reply"), edit: hasPerm(user, "tickets.edit"), close: hasPerm(user, "tickets.close"), del: hasPerm(user, "tickets.delete") }}
      />
    </>
  );
}
