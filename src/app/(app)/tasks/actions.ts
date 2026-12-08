"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf, hasPerm, type CurrentUser } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { enqueueDiscord, notifyUsers } from "@/lib/server/notify";
import { deleteStoredFile } from "@/lib/server/storage";
import { LABELS, displayName } from "@/lib/format";

const STATUS = z.enum(["OPEN", "IN_PROGRESS", "WAITING", "DONE", "CANCELLED"]);

async function loadTask(id: string, user: CurrentUser, mode: "edit" | "delete") {
  const t = await db.task.findUnique({ where: { id }, include: { assignee: true } });
  if (!t) throw new ActionError("Aufgabe nicht gefunden.");
  const own = t.creatorId === user.id || t.assigneeId === user.id;
  if (mode === "delete" ? !(hasPerm(user, "tasks.manage") || t.creatorId === user.id) : !(hasPerm(user, "tasks.manage") || own)) {
    throw new ActionError("Keine Berechtigung für diese Aufgabe.");
  }
  return t;
}

const taskSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(2, "Titel zu kurz").max(200),
  description: z.string().trim().max(10000).optional(),
  status: STATUS.default("OPEN"),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).default("NORMAL"),
  category: z.string().trim().max(60).optional(),
  dueAt: z.coerce.date().optional(),
  progress: z.coerce.number().int().min(0).max(100).default(0),
  assigneeId: z.string().optional(),
});

export const saveTask = secureAction(["tasks.create", "tasks.manage"], taskSchema, async (input, user) => {
  const existing = input.id ? await loadTask(input.id, user, "edit") : null;
  if (input.assigneeId) {
    const a = await db.user.findUnique({ where: { id: input.assigneeId }, select: { status: true } });
    if (!a || a.status !== "ACTIVE") throw new ActionError("Verantwortliche Person ist nicht aktiv.");
  }
  const done = input.status === "DONE";
  const data = {
    title: input.title, description: input.description ?? null, status: input.status, priority: input.priority, category: input.category ?? null,
    dueAt: input.dueAt ?? null, progress: done ? 100 : input.progress, assigneeId: input.assigneeId ?? null,
    completedAt: done ? (existing?.completedAt ?? new Date()) : null,
  };

  const saved = await db.$transaction(async (tx) => {
    const last = existing ? null : await tx.task.findFirst({ where: { status: input.status }, orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });
    const t = existing
      ? await tx.task.update({ where: { id: existing.id }, data, include: { assignee: true } })
      : await tx.task.create({ data: { ...data, creatorId: user.id, sortOrder: (last?.sortOrder ?? 0) + 1000 }, include: { assignee: true } });

    const completedNow = done && existing?.status !== "DONE";
    await recordEvent(
      {
        type: !existing ? "task_created" : completedNow ? "task_completed" : "task_updated", category: "tasks", module: "Aufgaben", actor: actorOf(user), source: "WEB",
        severity: completedNow ? "SUCCESS" : "INFO",
        summary: !existing ? `Aufgabe erstellt: ${t.title}` : completedNow ? `Aufgabe erledigt: ${t.title}` : `Aufgabe aktualisiert: ${t.title}`,
        fields: [
          { name: "Aufgabe", value: t.title }, { name: "Priorität", value: LABELS.priority[t.priority] },
          { name: "Verantwortlich", value: t.assignee ? displayName(t.assignee) : "—" },
        ],
        report: !existing || completedNow,
        audit: {
          action: existing ? "update" : "create", entityType: "Task", entityId: t.id,
          oldValue: existing ? { status: existing.status, assigneeId: existing.assigneeId, priority: existing.priority, dueAt: existing.dueAt, progress: existing.progress } : undefined,
          newValue: { status: t.status, assigneeId: t.assigneeId, priority: t.priority, dueAt: t.dueAt, progress: t.progress },
        },
      },
      tx,
    );
    if (t.assigneeId && t.assigneeId !== user.id && t.assigneeId !== existing?.assigneeId) {
      await notifyUsers([t.assigneeId], { type: "task", title: `Neue Aufgabe: ${t.title}`, body: t.dueAt ? `Fällig am ${t.dueAt.toLocaleDateString("de-DE")}` : undefined, link: `/tasks?task=${t.id}` }, tx);
    }
    if (completedNow && t.creatorId && t.creatorId !== user.id) {
      await notifyUsers([t.creatorId], { type: "task", title: `Erledigt: ${t.title}`, link: `/tasks?task=${t.id}` }, tx);
    }
    return { t, completedNow, assigned: t.assigneeId !== existing?.assigneeId && !!t.assigneeId };
  });

  if (saved.assigned && saved.t.assignee?.discordId) {
    await enqueueDiscord("task.assigned", { taskId: saved.t.id }, `task-assign:${saved.t.id}:${saved.t.assigneeId}`);
  }
  revalidatePath("/tasks");
  return { ok: true, data: { id: saved.t.id }, message: existing ? "Aufgabe gespeichert." : "Aufgabe erstellt." };
});

/** Kanban: Status und Reihenfolge per Drag & Drop */
export const moveTask = secureAction(
  ["tasks.create", "tasks.manage"],
  z.object({ id: z.string(), status: STATUS, beforeId: z.string().nullable(), afterId: z.string().nullable() }),
  async ({ id, status, beforeId, afterId }, user) => {
    const t = await loadTask(id, user, "edit");
    const [before, after] = await Promise.all([
      beforeId ? db.task.findUnique({ where: { id: beforeId }, select: { sortOrder: true } }) : null,
      afterId ? db.task.findUnique({ where: { id: afterId }, select: { sortOrder: true } }) : null,
    ]);
    const sortOrder =
      before && after ? (before.sortOrder + after.sortOrder) / 2 : before ? before.sortOrder + 1000 : after ? after.sortOrder - 1000 : 1000;
    const done = status === "DONE";
    await db.$transaction(async (tx) => {
      await tx.task.update({
        where: { id },
        data: { status, sortOrder, ...(done ? { progress: 100, completedAt: t.completedAt ?? new Date() } : { completedAt: null }) },
      });
      if (t.status !== status) {
        await recordEvent(
          {
            type: done ? "task_completed" : "task_status", category: "tasks", module: "Aufgaben", actor: actorOf(user), source: "WEB",
            severity: done ? "SUCCESS" : "INFO", summary: `${t.title}: ${LABELS.taskStatus[t.status]} → ${LABELS.taskStatus[status]}`,
            fields: [{ name: "Aufgabe", value: t.title }, { name: "Status", value: LABELS.taskStatus[status] }], report: done,
            audit: { action: "status", entityType: "Task", entityId: id, oldValue: { status: t.status }, newValue: { status } },
          },
          tx,
        );
        if (done && t.creatorId && t.creatorId !== user.id) await notifyUsers([t.creatorId], { type: "task", title: `Erledigt: ${t.title}`, link: `/tasks?task=${id}` }, tx);
      }
    });
    revalidatePath("/tasks");
    return { ok: true };
  },
);

export const deleteTask = secureAction(["tasks.create", "tasks.manage"], z.object({ id: z.string() }), async ({ id }, user) => {
  const t = await loadTask(id, user, "delete");
  const files = await db.attachment.findMany({ where: { taskId: id }, select: { storagePath: true } });
  await db.$transaction(async (tx) => {
    await tx.task.delete({ where: { id } });
    await recordEvent(
      {
        type: "task_deleted", category: "tasks", module: "Aufgaben", actor: actorOf(user), source: "WEB", summary: `Aufgabe gelöscht: ${t.title}`, report: false,
        audit: { action: "delete", entityType: "Task", entityId: id, oldValue: { title: t.title, status: t.status } },
      },
      tx,
    );
  });
  await Promise.all(files.map((f) => deleteStoredFile(f.storagePath)));
  revalidatePath("/tasks");
  return { ok: true, message: "Aufgabe gelöscht." };
});

export const addTaskComment = secureAction("tasks.view", z.object({ taskId: z.string(), content: z.string().trim().min(1).max(5000) }), async ({ taskId, content }, user) => {
  const t = await db.task.findUnique({ where: { id: taskId } });
  if (!t) throw new ActionError("Aufgabe nicht gefunden.");
  await db.$transaction(async (tx) => {
    await tx.taskComment.create({ data: { taskId, content, authorId: user.id } });
    await notifyUsers(
      [t.assigneeId, t.creatorId].filter((x) => x && x !== user.id),
      { type: "task", title: `Neuer Kommentar: ${t.title}`, body: content.slice(0, 140), link: `/tasks?task=${taskId}` },
      tx,
    );
  });
  revalidatePath("/tasks");
  return { ok: true };
});

export const deleteTaskComment = secureAction("tasks.view", z.object({ id: z.string() }), async ({ id }, user) => {
  const c = await db.taskComment.findUnique({ where: { id } });
  if (!c) throw new ActionError("Kommentar nicht gefunden.");
  if (c.authorId !== user.id && !hasPerm(user, "tasks.manage")) throw new ActionError("Keine Berechtigung.");
  await db.taskComment.delete({ where: { id } });
  revalidatePath("/tasks");
  return { ok: true };
});

export const deleteTaskAttachment = secureAction("tasks.view", z.object({ id: z.string() }), async ({ id }, user) => {
  const a = await db.attachment.findUnique({ where: { id }, include: { task: true } });
  if (!a?.task) throw new ActionError("Anhang nicht gefunden.");
  if (a.uploadedById !== user.id && !hasPerm(user, "tasks.manage")) throw new ActionError("Keine Berechtigung.");
  await db.attachment.delete({ where: { id } });
  await deleteStoredFile(a.storagePath);
  revalidatePath("/tasks");
  return { ok: true, message: "Anhang entfernt." };
});
