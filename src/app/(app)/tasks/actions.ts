"use server";

import { revalidatePath } from "next/cache";
import { t as tt, intlLocale } from "@/lib/i18n";
import { z } from "zod";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf, hasPerm, type CurrentUser } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { enqueueDiscord, notifyUsers } from "@/lib/server/notify";
import { deleteStoredFile } from "@/lib/server/storage";
import { LABELS, displayName } from "@/lib/format";
import { canBeAssigned, canManageProject, canSeeProject } from "@/lib/task-projects";
import { ensureColumns } from "@/lib/server/task-columns";

const STATUS = z.enum(["OPEN", "IN_PROGRESS", "WAITING", "DONE", "CANCELLED"]);

const projectInclude = { members: { select: { userId: true } } } as const;
type ProjectRow = { id: string; name: string; visibility: "TEAM" | "PRIVATE" | "SHARED"; ownerId: string | null; members: { userId: string }[] };
const access = (p: ProjectRow) => ({ visibility: p.visibility, ownerId: p.ownerId, memberIds: p.members.map((m) => m.userId) });
/** Nicht-Team-Projekte: keine Titel in Aktivität/Discord-Report */
const isPrivate = (p: ProjectRow | null | undefined) => !!p && p.visibility !== "TEAM";

/** Projekt laden und Sichtbarkeit prüfen – unsichtbare Projekte gelten als „nicht gefunden“ */
async function loadProject(id: string, user: CurrentUser) {
  const p = await db.taskProject.findUnique({ where: { id }, include: projectInclude });
  if (!p || !canSeeProject(access(p), user.id)) throw new ActionError(tt("Projekt nicht gefunden."));
  return p;
}

async function loadTask(id: string, user: CurrentUser, mode: "edit" | "delete" | "view") {
  const t = await db.task.findUnique({ where: { id }, include: { assignee: true, project: { include: projectInclude } } });
  if (!t || (t.project && !canSeeProject(access(t.project), user.id))) throw new ActionError(tt("Aufgabe nicht gefunden."));
  if (mode === "view") return t;
  // In privaten/geteilten Projekten dürfen alle Mitglieder Aufgaben bearbeiten
  const member = isPrivate(t.project);
  const own = t.creatorId === user.id || t.assigneeId === user.id || member;
  if (mode === "delete" ? !(hasPerm(user, "tasks.manage") || t.creatorId === user.id || member) : !(hasPerm(user, "tasks.manage") || own)) {
    throw new ActionError(tt("Keine Berechtigung für diese Aufgabe."));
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
  /// "" = Allgemein (ohne Projekt); weggelassen = unverändert
  projectId: z.string().max(40).optional(),
  /// Spalte im Board (bestimmt den Status)
  columnId: z.string().max(40).optional(),
});

/** Spalte prüfen: muss zum Reiter gehören */
async function loadColumn(columnId: string, projectId: string | null) {
  const c = await db.taskColumn.findUnique({ where: { id: columnId } });
  if (!c || c.projectId !== projectId) throw new ActionError(tt("Spalte nicht gefunden."));
  return c;
}

/** Wer die Spalten eines Reiters bearbeiten darf */
async function assertBoardManager(projectId: string | null, user: CurrentUser) {
  if (!projectId) {
    if (!hasPerm(user, "tasks.manage")) throw new ActionError(tt("Nur Aufgaben-Verwalter können die Spalten im Reiter „Allgemein“ ändern."));
    return null;
  }
  const p = await loadProject(projectId, user);
  if (!canManageProject(access(p), user.id, hasPerm(user, "tasks.manage"))) throw new ActionError(tt("Keine Berechtigung, die Spalten dieses Projekts zu ändern."));
  return p;
}

export const saveTask = secureAction(["tasks.create", "tasks.manage"], taskSchema, async (input, user) => {
  const existing = input.id ? await loadTask(input.id, user, "edit") : null;
  const projectId = input.projectId === undefined ? (existing?.projectId ?? null) : input.projectId || null;
  const project = projectId ? await loadProject(projectId, user) : null;
  if (input.assigneeId) {
    const a = await db.user.findUnique({ where: { id: input.assigneeId }, select: { status: true } });
    if (!a || a.status !== "ACTIVE") throw new ActionError(tt("Verantwortliche Person ist nicht aktiv."));
    if (project && !canBeAssigned(access(project), input.assigneeId)) throw new ActionError(tt("Die Person hat keinen Zugriff auf dieses Projekt."));
  }
  const quiet = isPrivate(project);
  // Spalte bestimmt den Status; beim Wechsel des Reiters ohne Spalte → erste passende Spalte im neuen Reiter
  const projectChanged = !!existing && existing.projectId !== projectId;
  const column = input.columnId && !projectChanged ? await loadColumn(input.columnId, projectId) : null;
  if (column) input.status = column.status;
  const done = input.status === "DONE";
  const data = {
    title: input.title, description: input.description ?? null, status: input.status, priority: input.priority, category: input.category ?? null,
    dueAt: input.dueAt ?? null, progress: done ? 100 : input.progress, assigneeId: input.assigneeId ?? null,
    completedAt: done ? (existing?.completedAt ?? new Date()) : null,
    projectId,
    columnId: column?.id ?? (projectChanged ? null : (existing?.columnId ?? null)),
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
        // Private/geteilte Projekte: keine Titel in Aktivität und Discord-Report
        summary: quiet
          ? (!existing ? tt("Aufgabe in einem privaten Projekt erstellt") : completedNow ? tt("Aufgabe in einem privaten Projekt erledigt") : tt("Aufgabe in einem privaten Projekt aktualisiert"))
          : !existing ? tt("Aufgabe erstellt: {0}", t.title) : completedNow ? tt("Aufgabe erledigt: {0}", t.title) : tt("Aufgabe aktualisiert: {0}", t.title),
        fields: quiet ? [] : [
          { name: tt("Aufgabe"), value: t.title }, { name: tt("Priorität"), value: LABELS.priority[t.priority] },
          { name: tt("Verantwortlich"), value: t.assignee ? displayName(t.assignee) : "—" },
        ],
        report: !quiet && (!existing || completedNow),
        audit: {
          action: existing ? "update" : "create", entityType: "Task", entityId: t.id,
          oldValue: existing ? { status: existing.status, assigneeId: existing.assigneeId, priority: existing.priority, dueAt: existing.dueAt, progress: existing.progress } : undefined,
          newValue: { status: t.status, assigneeId: t.assigneeId, priority: t.priority, dueAt: t.dueAt, progress: t.progress },
        },
      },
      tx,
    );
    if (t.assigneeId && t.assigneeId !== user.id && t.assigneeId !== existing?.assigneeId) {
      await notifyUsers([t.assigneeId], { type: "task", title: tt("Neue Aufgabe: {0}", t.title), body: t.dueAt ? tt("Fällig am {0}", t.dueAt.toLocaleDateString(intlLocale())) : undefined, link: `/tasks?task=${t.id}` }, tx);
    }
    if (completedNow && t.creatorId && t.creatorId !== user.id) {
      await notifyUsers([t.creatorId], { type: "task", title: tt("Erledigt: {0}", t.title), link: `/tasks?task=${t.id}` }, tx);
    }
    return { t, completedNow, assigned: t.assigneeId !== existing?.assigneeId && !!t.assigneeId };
  });

  if (saved.assigned && saved.t.assignee?.discordId) {
    await enqueueDiscord("task.assigned", { taskId: saved.t.id }, `task-assign:${saved.t.id}:${saved.t.assigneeId}`);
  }
  revalidatePath("/tasks");
  return { ok: true, data: { id: saved.t.id }, message: existing ? tt("Aufgabe gespeichert.") : tt("Aufgabe erstellt.") };
});

/** Kanban: Status und Reihenfolge per Drag & Drop */
export const moveTask = secureAction(
  ["tasks.create", "tasks.manage"],
  z.object({ id: z.string(), columnId: z.string(), beforeId: z.string().nullable(), afterId: z.string().nullable() }),
  async ({ id, columnId, beforeId, afterId }, user) => {
    const t = await loadTask(id, user, "edit");
    const column = await loadColumn(columnId, t.projectId);
    const status = column.status;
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
        data: { status, columnId: column.id, sortOrder, ...(done ? { progress: 100, completedAt: t.completedAt ?? new Date() } : { completedAt: null }) },
      });
      if (t.status !== status) {
        await recordEvent(
          {
            type: done ? "task_completed" : "task_status", category: "tasks", module: "Aufgaben", actor: actorOf(user), source: "WEB",
            severity: done ? "SUCCESS" : "INFO", summary: isPrivate(t.project) ? tt("Aufgabe in privatem Projekt: {0} → {1}", LABELS.taskStatus[t.status], LABELS.taskStatus[status]) : `${t.title}: ${LABELS.taskStatus[t.status]} → ${LABELS.taskStatus[status]}`,
            fields: isPrivate(t.project) ? [] : [{ name: tt("Aufgabe"), value: t.title }, { name: "Status", value: LABELS.taskStatus[status] }], report: done && !isPrivate(t.project),
            audit: { action: "status", entityType: "Task", entityId: id, oldValue: { status: t.status }, newValue: { status } },
          },
          tx,
        );
        if (done && t.creatorId && t.creatorId !== user.id) await notifyUsers([t.creatorId], { type: "task", title: tt("Erledigt: {0}", t.title), link: `/tasks?task=${id}` }, tx);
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
        type: "task_deleted", category: "tasks", module: "Aufgaben", actor: actorOf(user), source: "WEB", summary: isPrivate(t.project) ? tt("Aufgabe in privatem Projekt gelöscht") : tt("Aufgabe gelöscht: {0}", t.title), report: false,
        audit: { action: "delete", entityType: "Task", entityId: id, oldValue: { title: t.title, status: t.status } },
      },
      tx,
    );
  });
  await Promise.all(files.map((f) => deleteStoredFile(f.storagePath)));
  revalidatePath("/tasks");
  return { ok: true, message: tt("Aufgabe gelöscht.") };
});

export const addTaskComment = secureAction("tasks.view", z.object({ taskId: z.string(), content: z.string().trim().min(1).max(5000) }), async ({ taskId, content }, user) => {
  const t = await loadTask(taskId, user, "view");
  await db.$transaction(async (tx) => {
    await tx.taskComment.create({ data: { taskId, content, authorId: user.id } });
    await notifyUsers(
      [t.assigneeId, t.creatorId].filter((x) => x && x !== user.id),
      { type: "task", title: tt("Neuer Kommentar: {0}", t.title), body: content.slice(0, 140), link: `/tasks?task=${taskId}` },
      tx,
    );
  });
  revalidatePath("/tasks");
  return { ok: true };
});

export const deleteTaskComment = secureAction("tasks.view", z.object({ id: z.string() }), async ({ id }, user) => {
  const c = await db.taskComment.findUnique({ where: { id } });
  if (!c) throw new ActionError(tt("Kommentar nicht gefunden."));
  await loadTask(c.taskId, user, "view");
  if (c.authorId !== user.id && !hasPerm(user, "tasks.manage")) throw new ActionError(tt("Keine Berechtigung."));
  await db.taskComment.delete({ where: { id } });
  revalidatePath("/tasks");
  return { ok: true };
});

export const deleteTaskAttachment = secureAction("tasks.view", z.object({ id: z.string() }), async ({ id }, user) => {
  const a = await db.attachment.findUnique({ where: { id }, include: { task: true } });
  if (!a?.task) throw new ActionError(tt("Anhang nicht gefunden."));
  await loadTask(a.task.id, user, "view");
  if (a.uploadedById !== user.id && !hasPerm(user, "tasks.manage")) throw new ActionError(tt("Keine Berechtigung."));
  await db.attachment.delete({ where: { id } });
  await deleteStoredFile(a.storagePath);
  revalidatePath("/tasks");
  return { ok: true, message: tt("Anhang entfernt.") };
});

// ───────────── Projekte (eigene Reiter) ─────────────

const projectSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Name zu kurz").max(60),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#ffffff"),
  visibility: z.enum(["TEAM", "PRIVATE", "SHARED"]),
  memberIds: z.array(z.string()).max(100).default([]),
});

export const saveProject = secureAction(["tasks.create", "tasks.manage"], projectSchema, async (input, user) => {
  const existing = input.id ? await loadProject(input.id, user) : null;
  if (existing && !canManageProject(access(existing), user.id, hasPerm(user, "tasks.manage"))) throw new ActionError(tt("Nur der Ersteller kann dieses Projekt ändern."));
  const memberIds = input.visibility === "SHARED" ? [...new Set(input.memberIds)].filter((id) => id !== (existing?.ownerId ?? user.id)) : [];
  if (input.visibility === "SHARED" && !memberIds.length) throw new ActionError(tt("Bitte mindestens eine Person auswählen, mit der das Projekt geteilt wird."));
  if (memberIds.length) {
    const ok = await db.user.count({ where: { id: { in: memberIds }, status: "ACTIVE" } });
    if (ok !== memberIds.length) throw new ActionError(tt("Mindestens eine ausgewählte Person ist nicht aktiv."));
  }
  const p = await db.$transaction(async (tx) => {
    const last = existing ? null : await tx.taskProject.findFirst({ orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });
    const saved = existing
      ? await tx.taskProject.update({ where: { id: existing.id }, data: { name: input.name, color: input.color, visibility: input.visibility } })
      : await tx.taskProject.create({ data: { name: input.name, color: input.color, visibility: input.visibility, ownerId: user.id, sortOrder: (last?.sortOrder ?? 0) + 1 } });
    await tx.taskProjectMember.deleteMany({ where: { projectId: saved.id } });
    if (memberIds.length) await tx.taskProjectMember.createMany({ data: memberIds.map((userId) => ({ projectId: saved.id, userId })) });
    // Verantwortliche ohne Zugriff verlieren die Zuweisung (sonst sähen sie Aufgaben ohne Projekt-Zugriff)
    if (input.visibility !== "TEAM") {
      const allowed = [saved.ownerId, ...memberIds].filter((x): x is string => !!x);
      await tx.task.updateMany({ where: { projectId: saved.id, assigneeId: { notIn: allowed } }, data: { assigneeId: null } });
    }
    const added = memberIds.filter((id) => !existing?.members.some((m) => m.userId === id));
    if (added.length) await notifyUsers(added, { type: "task", title: tt("Projekt mit dir geteilt: {0}", saved.name), link: `/tasks?project=${saved.id}` }, tx);
    await recordEvent(
      {
        type: existing ? "task_project_updated" : "task_project_created", category: "tasks", module: "Aufgaben", actor: actorOf(user), source: "WEB", report: false,
        summary: input.visibility === "TEAM" ? tt("Projekt {0}: {1}", existing ? tt("geändert") : "angelegt", saved.name) : tt("Privates Projekt {0}", existing ? tt("geändert") : "angelegt"),
        audit: { action: existing ? "update" : "create", entityType: "TaskProject", entityId: saved.id, newValue: { visibility: input.visibility, members: memberIds.length } },
      },
      tx,
    );
    return saved;
  });
  revalidatePath("/tasks");
  return { ok: true, data: { id: p.id }, message: existing ? tt("Projekt gespeichert.") : tt("Projekt angelegt.") };
});

export const deleteProject = secureAction(["tasks.create", "tasks.manage"], z.object({ id: z.string() }), async ({ id }, user) => {
  const p = await loadProject(id, user);
  if (!canManageProject(access(p), user.id, hasPerm(user, "tasks.manage"))) throw new ActionError(tt("Nur der Ersteller kann dieses Projekt löschen."));
  const files = await db.attachment.findMany({ where: { task: { projectId: id } }, select: { storagePath: true } });
  const count = await db.task.count({ where: { projectId: id } });
  await db.$transaction(async (tx) => {
    await tx.taskProject.delete({ where: { id } }); // Aufgaben werden mitgelöscht (Cascade)
    await recordEvent(
      {
        type: "task_project_deleted", category: "tasks", module: "Aufgaben", actor: actorOf(user), source: "WEB", report: false,
        summary: p.visibility === "TEAM" ? tt("Projekt gelöscht: {0} ({1} Aufgaben)", p.name, count) : tt("Privates Projekt gelöscht"),
        audit: { action: "delete", entityType: "TaskProject", entityId: id, oldValue: { tasks: count } },
      },
      tx,
    );
  });
  await Promise.all(files.map((f) => (f.storagePath ? deleteStoredFile(f.storagePath) : undefined)));
  revalidatePath("/tasks");
  return { ok: true, message: tt("Projekt gelöscht ({0} Aufgaben).", count) };
});

// ───────────── Spalten (frei benennbar je Reiter) ─────────────

export const saveColumn = secureAction(
  ["tasks.create", "tasks.manage"],
  z.object({ id: z.string().optional(), projectId: z.string().max(40).nullable(), title: z.string().trim().min(1, "Name fehlt").max(40, "Höchstens 40 Zeichen"), status: STATUS }),
  async (input, user) => {
    const project = await assertBoardManager(input.projectId, user);
    const cols = await ensureColumns(input.projectId);
    if (input.id) {
      const c = await loadColumn(input.id, input.projectId);
      await db.$transaction(async (tx) => {
        await tx.taskColumn.update({ where: { id: c.id }, data: { title: input.title, status: input.status } });
        // Art geändert → Aufgaben der Spalte übernehmen den neuen Status
        if (c.status !== input.status) {
          const done = input.status === "DONE";
          await tx.task.updateMany({ where: { columnId: c.id }, data: { status: input.status, ...(done ? { progress: 100, completedAt: new Date() } : { completedAt: null }) } });
          await tx.task.updateMany({ where: { columnId: null, projectId: input.projectId, status: c.status }, data: { columnId: c.id } });
        }
      });
    } else {
      if (cols.length >= 12) throw new ActionError(tt("Höchstens 12 Spalten pro Reiter."));
      await db.taskColumn.create({ data: { projectId: input.projectId, title: input.title, status: input.status, sortOrder: (cols.at(-1)?.sortOrder ?? 0) + 10 } });
    }
    await recordEvent({
      type: input.id ? "task_column_updated" : "task_column_created", category: "tasks", module: "Aufgaben", actor: actorOf(user), source: "WEB", report: false,
      summary: isPrivate(project) ? tt("Spalte in privatem Projekt geändert") : tt("Spalte {0}: {1}", input.id ? tt("geändert") : "angelegt", input.title),
    });
    revalidatePath("/tasks");
    return { ok: true, message: input.id ? tt("Spalte gespeichert.") : tt("Spalte angelegt.") };
  },
);

export const moveColumn = secureAction(["tasks.create", "tasks.manage"], z.object({ id: z.string(), dir: z.enum(["left", "right"]) }), async ({ id, dir }, user) => {
  const c = await db.taskColumn.findUnique({ where: { id } });
  if (!c) throw new ActionError(tt("Spalte nicht gefunden."));
  await assertBoardManager(c.projectId, user);
  const cols = await ensureColumns(c.projectId);
  const i = cols.findIndex((x) => x.id === id);
  const j = dir === "left" ? i - 1 : i + 1;
  if (j < 0 || j >= cols.length) return { ok: true };
  const order = [...cols];
  [order[i], order[j]] = [order[j], order[i]];
  await db.$transaction(order.map((x, k) => db.taskColumn.update({ where: { id: x.id }, data: { sortOrder: k * 10 } })));
  revalidatePath("/tasks");
  return { ok: true };
});

export const deleteColumn = secureAction(["tasks.create", "tasks.manage"], z.object({ id: z.string() }), async ({ id }, user) => {
  const c = await db.taskColumn.findUnique({ where: { id } });
  if (!c) throw new ActionError(tt("Spalte nicht gefunden."));
  const project = await assertBoardManager(c.projectId, user);
  const cols = await ensureColumns(c.projectId);
  if (cols.length <= 1) throw new ActionError(tt("Die letzte Spalte kann nicht gelöscht werden."));
  // Aufgaben wandern in eine Spalte gleicher Art, sonst in die erste Spalte
  const target = cols.find((x) => x.id !== c.id && x.status === c.status) ?? cols.find((x) => x.id !== c.id)!;
  const moved = await db.$transaction(async (tx) => {
    const r = await tx.task.updateMany({ where: { OR: [{ columnId: c.id }, { columnId: null, projectId: c.projectId, status: c.status }] }, data: { columnId: target.id, status: target.status } });
    await tx.taskColumn.delete({ where: { id: c.id } });
    await recordEvent({
      type: "task_column_deleted", category: "tasks", module: "Aufgaben", actor: actorOf(user), source: "WEB", report: false,
      summary: isPrivate(project) ? tt("Spalte in privatem Projekt gelöscht") : tt("Spalte gelöscht: {0} (Aufgaben → {1})", c.title, target.title),
    }, tx);
    return r.count;
  });
  revalidatePath("/tasks");
  return { ok: true, message: moved ? tt("Spalte gelöscht – {0} Aufgabe(n) nach „{1}“ verschoben.", moved, target.title) : tt("Spalte gelöscht.") };
});
