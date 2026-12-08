import { daysAgo } from "@/lib/time";
import type { Metadata } from "next";
import type { Prisma } from "@/generated/prisma/client";
import { hasPerm, requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { displayName } from "@/lib/format";
import { sp, type PageArgs } from "@/lib/types";
import { TaskBoard, type BoardTask } from "./task-board";

export const metadata: Metadata = { title: "Aufgaben" };

export default async function TasksPage({ searchParams }: PageArgs) {
  const user = await requirePermission("tasks.view");
  const params = await searchParams;
  const scope = sp(params, "scope") ?? "all";
  const q = sp(params, "q");
  const category = sp(params, "category");

  const where: Prisma.TaskWhereInput = {
    ...(scope === "mine" ? { assigneeId: user.id } : scope === "created" ? { creatorId: user.id } : {}),
    ...(category ? { category } : {}),
    ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }] } : {}),
    // Erledigte/abgebrochene nur der letzten 30 Tage, damit das Board übersichtlich bleibt
    AND: [{ OR: [{ status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } }, { updatedAt: { gte: daysAgo(30) } }] }],
  };

  const [tasks, users, categories] = await Promise.all([
    db.task.findMany({
      where,
      orderBy: { sortOrder: "asc" },
      include: {
        assignee: { select: { id: true, username: true, firstName: true, lastName: true, avatarPath: true } },
        creator: { select: { id: true, username: true, firstName: true, lastName: true } },
        comments: { orderBy: { createdAt: "asc" }, include: { author: { select: { id: true, username: true, firstName: true, lastName: true, avatarPath: true } } } },
        attachments: { select: { id: true, filename: true, size: true, mimeType: true, uploadedById: true } },
      },
    }),
    db.user.findMany({ where: { status: "ACTIVE", member: { isNot: null } }, select: { id: true, username: true, firstName: true, lastName: true }, orderBy: { username: "asc" } }),
    db.task.findMany({ where: { category: { not: null } }, distinct: ["category"], select: { category: true } }),
  ]);

  const manage = hasPerm(user, "tasks.manage");
  const board: BoardTask[] = tasks.map((t) => ({
    id: t.id, title: t.title, description: t.description, status: t.status, priority: t.priority, category: t.category,
    dueAt: t.dueAt?.toISOString() ?? null, progress: t.progress, sortOrder: t.sortOrder,
    assignee: t.assignee ? { id: t.assignee.id, name: displayName(t.assignee), hasAvatar: !!t.assignee.avatarPath } : null,
    creator: t.creator ? { id: t.creator.id, name: displayName(t.creator) } : null,
    createdAt: t.createdAt.toISOString(),
    comments: t.comments.map((c) => ({ id: c.id, content: c.content, createdAt: c.createdAt.toISOString(), author: c.author ? { id: c.author.id, name: displayName(c.author), hasAvatar: !!c.author.avatarPath } : null, canDelete: manage || c.authorId === user.id })),
    attachments: t.attachments.map((a) => ({ ...a, canDelete: manage || a.uploadedById === user.id })),
    canEdit: manage || t.creatorId === user.id || t.assigneeId === user.id,
    canDelete: manage || t.creatorId === user.id,
  }));

  return (
    <TaskBoard
      tasks={board}
      users={users.map((u) => ({ id: u.id, name: displayName(u) }))}
      categories={categories.map((c) => c.category!).filter(Boolean)}
      canCreate={hasPerm(user, "tasks.create") || manage}
      selfId={user.id}
      scope={scope}
      openTaskId={sp(params, "task") ?? null}
    />
  );
}
