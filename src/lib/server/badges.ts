import { db } from "./db";
import { chatUnreadTotal } from "./chat";
import { can, type AccessContext } from "@/lib/permissions";

/** Zähler für die Sidebar – nur für Module, die der Benutzer sehen darf. */
export async function getNavBadges(userId: string, access: AccessContext) {
  const community = can(access, "bot.configure") || can(access, "bot.moderate");
  const [tickets, applications, tasks, notifications, messages, announcements, chat, suggestions] = await Promise.all([
    can(access, "tickets.view") ? db.ticket.count({ where: { status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } } }) : 0,
    can(access, "applications.view") ? db.application.count({ where: { status: "NEW", anonymizedAt: null } }) : 0,
    can(access, "tasks.view") ? db.task.count({ where: { assigneeId: userId, status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } } }) : 0,
    db.notification.count({ where: { userId, readAt: null } }),
    can(access, "messages.use") ? db.internalMessage.count({ where: { recipientId: userId, readAt: null, deletedByRecipient: false } }) : 0,
    can(access, "announcements.view")
      ? db.announcement.count({
          where: {
            publishedAt: { lte: new Date() },
            OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
            reads: { none: { userId } },
          },
        })
      : 0,
    can(access, "messages.use") ? chatUnreadTotal(userId).catch(() => 0) : 0,
    community ? db.suggestion.count({ where: { status: { in: ["OPEN", "REVIEW"] } } }) : 0,
  ]);
  return { tickets, applications, tasks, notifications, messages, announcements, chat, suggestions } as Record<string, number>;
}
