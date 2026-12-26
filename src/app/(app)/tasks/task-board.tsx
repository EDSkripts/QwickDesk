"use client";

import { useMemo, useRef, useState } from "react";
import { t as tt } from "@/lib/i18n";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCorners, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragOverEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CalendarClock, ChevronLeft, ChevronRight, Loader2, Lock, MessageSquare, MoreHorizontal, Paperclip, Pencil, Plus, Send, Trash2, Upload, Users } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ConfirmDialogTrigger, FormRow, NativeSelect } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { Pill, StatusPill } from "@/components/common/page";
import { UserAvatar } from "@/components/common/user-avatar";
import { LABELS, fmtDate, fmtRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { addTaskComment, deleteColumn, deleteTask, deleteTaskAttachment, deleteTaskComment, moveColumn, moveTask, saveColumn, saveTask } from "./actions";
import { ProjectDialog } from "./project-dialog";

export type BoardProject = {
  id: string; name: string; color: string; visibility: "TEAM" | "PRIVATE" | "SHARED"; memberIds: string[]; ownerId: string | null;
  ownerName: string | null; openCount: number; canManage: boolean;
};

type Status = "OPEN" | "IN_PROGRESS" | "WAITING" | "DONE" | "CANCELLED";
const COLUMNS: Status[] = ["OPEN", "IN_PROGRESS", "WAITING", "DONE", "CANCELLED"];
export type BoardColumn = { id: string; title: string; status: Status };
/** Art einer Spalte (bestimmt, ob Aufgaben darin als erledigt gelten) */
const KIND_LABEL: Record<Status, string> = { get OPEN() { return tt("Offen"); }, get IN_PROGRESS() { return tt("In Arbeit"); }, get WAITING() { return tt("Wartend"); }, get DONE() { return tt("Erledigt"); }, get CANCELLED() { return tt("Abgebrochen"); } };
const COL_ACCENT: Record<Status, string> = { OPEN: "bg-brand", IN_PROGRESS: "bg-warning", WAITING: "bg-violet-400", DONE: "bg-success", CANCELLED: "bg-slate-500" };

export type BoardTask = {
  id: string; title: string; description: string | null; status: Status; columnId: string; priority: "LOW" | "NORMAL" | "HIGH" | "URGENT"; category: string | null;
  dueAt: string | null; progress: number; sortOrder: number; assignee: { id: string; name: string; hasAvatar: boolean } | null;
  creator: { id: string; name: string } | null; createdAt: string;
  comments: { id: string; content: string; createdAt: string; author: { id: string; name: string; hasAvatar: boolean } | null; canDelete: boolean }[];
  attachments: { id: string; filename: string; size: number; mimeType: string; canDelete: boolean }[];
  canEdit: boolean; canDelete: boolean;
};

export function TaskBoard({ columns, canManageColumns, projects, projectId, generalOpen, tasks, users: allUsers, categories, canCreate, selfId, scope, openTaskId }: {
  columns: BoardColumn[]; canManageColumns: boolean;
  projects: BoardProject[]; projectId: string | null; generalOpen: number;
  tasks: BoardTask[]; users: { id: string; name: string }[]; categories: string[]; canCreate: boolean; selfId: string; scope: string; openTaskId: string | null;
}) {
  const project = projects.find((p) => p.id === projectId) ?? null;
  // Zuweisen nur an Personen mit Zugriff auf das Projekt
  const users = !project || project.visibility === "TEAM" ? allUsers : allUsers.filter((u) => u.id === project.ownerId || (project.visibility === "SHARED" && project.memberIds.includes(u.id)));
  const [projectDialog, setProjectDialog] = useState<BoardProject | "new" | null>(null);
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const colIds = columns.map((c) => c.id);
  const build = () => Object.fromEntries(colIds.map((c) => [c, tasks.filter((t) => t.columnId === c).map((t) => t.id)])) as Record<string, string[]>;
  const [columnDialog, setColumnDialog] = useState<BoardColumn | "new" | null>(null);
  const [cols, setCols] = useState(build);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(openTaskId);
  const [creating, setCreating] = useState<string | null>(null);
  const { run } = useAction();
  const startCol = useRef<string | null>(null);

  // Server-Daten haben sich geändert (router.refresh) → Spalten während des Renderns neu aufbauen
  const [prevTasks, setPrevTasks] = useState(tasks);
  const [prevColumns, setPrevColumns] = useState(columns);
  if (prevTasks !== tasks || prevColumns !== columns) {
    setPrevTasks(tasks);
    setPrevColumns(columns);
    setCols(build());
  }

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const findCol = (id: string): string | undefined => (colIds.includes(id) ? id : colIds.find((c) => cols[c]?.includes(id)));

  const onStart = (e: DragStartEvent) => { setActiveId(String(e.active.id)); startCol.current = findCol(String(e.active.id)) ?? null; };
  const onOver = (e: DragOverEvent) => {
    const activeCol = findCol(String(e.active.id));
    const overCol = e.over ? findCol(String(e.over.id)) : undefined;
    if (!activeCol || !overCol || activeCol === overCol) return;
    setCols((prev) => {
      const from = prev[activeCol].filter((x) => x !== e.active.id);
      const to = [...prev[overCol]];
      const idx = to.indexOf(String(e.over!.id));
      to.splice(idx >= 0 ? idx : to.length, 0, String(e.active.id));
      return { ...prev, [activeCol]: from, [overCol]: to };
    });
  };
  const onEnd = (e: DragEndEvent) => {
    setActiveId(null);
    const id = String(e.active.id);
    const col = findCol(id);
    if (!col || !e.over) return;
    let list = cols[col];
    const overIdx = list.indexOf(String(e.over.id));
    const curIdx = list.indexOf(id);
    if (overIdx >= 0 && overIdx !== curIdx) {
      list = [...list];
      list.splice(curIdx, 1);
      list.splice(overIdx, 0, id);
      setCols((prev) => ({ ...prev, [col]: list }));
    }
    const i = list.indexOf(id);
    const task = byId.get(id);
    if (!task?.canEdit) { toast.error(tt("Du kannst diese Aufgabe nicht verschieben.")); setCols(build()); return; }
    if (col === startCol.current && i === tasks.filter((t) => t.columnId === col).map((t) => t.id).indexOf(id)) return;
    run(() => moveTask({ id, columnId: col, beforeId: list[i - 1] ?? null, afterId: list[i + 1] ?? null }), { onSuccess: () => {} });
  };

  const setScope = (s: string) => {
    const n = new URLSearchParams(params.toString());
    n.set("scope", s);
    router.replace(`${pathname}?${n.toString()}`);
  };
  const setProject = (id: string | null) => {
    const n = new URLSearchParams(params.toString());
    if (id) n.set("project", id);
    else n.delete("project");
    n.delete("task");
    router.push(`${pathname}?${n.toString()}`);
  };
  const open = openId ? byId.get(openId) : undefined;

  return (
    <>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="nx-kicker mb-1.5">{tt("Organisation")}</p>
          <h1 className="text-2xl font-semibold tracking-[-0.03em] sm:text-[28px]">{tt("Aufgaben")}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{tt("Ziehe Karten zwischen den Spalten, um den Status zu ändern.")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border bg-card p-0.5">
            {[["all", tt("Alle")], ["mine", tt("Mir zugewiesen")], ["created", tt("Von mir erstellt")]].map(([k, l]) => (
              <button key={k} onClick={() => setScope(k)} className={cn("rounded-full px-3.5 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground", scope === k && "bg-white/[0.08] text-foreground")}>{l}</button>
            ))}
          </div>
          {canCreate && <Button className="rounded-full" onClick={() => setCreating(colIds[0] ?? null)}><Plus /> {tt("Aufgabe")}</Button>}
        </div>
      </div>

      <div className="mb-5 flex items-center gap-1.5 overflow-x-auto pb-1 nx-scroll" role="tablist" aria-label={tt("Projekte")}>
        <ProjectTab active={!project} onClick={() => setProject(null)} label={tt("Allgemein")} count={generalOpen} hint={tt("Aufgaben für das ganze Team")} />
        {projects.map((p) => (
          <ProjectTab key={p.id} active={project?.id === p.id} onClick={() => setProject(p.id)} label={p.name} count={p.openCount} color={p.color}
            icon={p.visibility === "PRIVATE" ? <Lock className="size-3" /> : p.visibility === "SHARED" ? <Users className="size-3" /> : null}
            hint={p.visibility === "PRIVATE" ? tt("Privat – nur für dich") : p.visibility === "SHARED" ? tt("Geteilt mit {0} Person(en){1}", p.memberIds.length, p.ownerName ? tt(" · von {0}", p.ownerName) : "") : tt("Ganzes Team")} />
        ))}
        {canCreate && (
          <button type="button" onClick={() => setProjectDialog("new")} className="mv-chip inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground">
            <Plus className="size-3.5" /> {tt("Projekt")}
          </button>
        )}
        {project?.canManage && (
          <button type="button" onClick={() => setProjectDialog(project)} aria-label={tt("Projekt bearbeiten")} title={tt("Projekt bearbeiten")} className="ml-1 shrink-0 rounded-full p-2 text-muted-foreground hover:bg-white/5 hover:text-foreground">
            <Pencil className="size-3.5" />
          </button>
        )}
      </div>

      <DndContext id="task-board" sensors={sensors} collisionDetection={closestCorners} onDragStart={onStart} onDragOver={onOver} onDragEnd={onEnd} onDragCancel={() => { setActiveId(null); setCols(build()); }}>
        <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
          {columns.map((c, i) => (
            <Column key={c.id} column={c} ids={cols[c.id] ?? []} byId={byId} onOpen={setOpenId} onAdd={canCreate ? () => setCreating(c.id) : undefined}
              manage={canManageColumns ? {
                edit: () => setColumnDialog(c),
                left: i > 0 ? () => run(() => moveColumn({ id: c.id, dir: "left" })) : undefined,
                right: i < columns.length - 1 ? () => run(() => moveColumn({ id: c.id, dir: "right" })) : undefined,
                remove: columns.length > 1 ? () => run(() => deleteColumn({ id: c.id })) : undefined,
              } : undefined} />
          ))}
          {canManageColumns && (
            <button type="button" onClick={() => setColumnDialog("new")} className="flex w-[220px] shrink-0 snap-start items-center justify-center gap-2 rounded-2xl border border-dashed text-sm text-muted-foreground transition-colors hover:border-white/25 hover:text-foreground">
              <Plus className="size-4" /> {tt("Spalte hinzufügen")}
            </button>
          )}
        </div>
        <DragOverlay>{activeId && byId.get(activeId) ? <Card task={byId.get(activeId)!} overlay /> : null}</DragOverlay>
      </DndContext>

      <TaskSheet
        task={open}
        newColumn={creating}
        columns={columns}
        users={users}
        categories={categories}
        selfId={selfId}
        projectId={projectId}
        projects={projects}
        onClose={() => { setOpenId(null); setCreating(null); }}
      />
      {columnDialog && <ColumnDialog column={columnDialog === "new" ? null : columnDialog} projectId={projectId} onClose={() => setColumnDialog(null)} />}
      {projectDialog && (
        <ProjectDialog project={projectDialog === "new" ? null : projectDialog} users={allUsers} selfId={selfId}
          onClose={() => setProjectDialog(null)} onSaved={(id) => { setProjectDialog(null); if (id) setProject(id); }} onDeleted={() => { setProjectDialog(null); setProject(null); }} />
      )}
    </>
  );
}

type ColumnManage = { edit: () => void; left?: () => void; right?: () => void; remove?: () => void };

function Column({ column, ids, byId, onOpen, onAdd, manage }: { column: BoardColumn; ids: string[]; byId: Map<string, BoardTask>; onOpen: (id: string) => void; onAdd?: () => void; manage?: ColumnManage }) {
  const status = column.status;
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  return (
    <div className="flex w-[290px] shrink-0 snap-start flex-col rounded-2xl border bg-surface/60">
      <div className="flex items-center gap-2 px-3.5 py-3">
        <span className={cn("size-2 rounded-full", COL_ACCENT[status])} />
        <span className="min-w-0 truncate text-sm font-medium" title={tt("{0} · Art: {1}", column.title, KIND_LABEL[status])}>{column.title}</span>
        <span className="nx-num text-xs text-muted-foreground">{ids.length}</span>
        <span className="ml-auto flex items-center">
          {onAdd && <button onClick={onAdd} className="rounded-md p-1 text-muted-foreground hover:bg-white/5 hover:text-foreground" aria-label={tt("Aufgabe in „{0}“ hinzufügen", column.title)}><Plus className="size-4" /></button>}
          {manage && <ColumnMenu column={column} manage={manage} count={ids.length} />}
        </span>
      </div>
      <SortableContext id={column.id} items={ids} strategy={verticalListSortingStrategy}>
        <div ref={setNodeRef} className={cn("flex min-h-[140px] flex-1 flex-col gap-2 rounded-b-2xl px-2 pb-2 transition-colors", isOver && "bg-brand/5")}>
          {ids.map((id) => byId.get(id) && <SortableCard key={id} task={byId.get(id)!} onOpen={() => onOpen(id)} />)}
          {ids.length === 0 && <div className="grid flex-1 place-items-center rounded-xl border border-dashed text-xs text-muted-foreground/60">{tt("Hierher ziehen")}</div>}
        </div>
      </SortableContext>
    </div>
  );
}

function SortableCard({ task, onOpen }: { task: BoardTask; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id, disabled: !task.canEdit });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} {...attributes} {...listeners} className={cn(isDragging && "opacity-30")}>
      <Card task={task} onOpen={onOpen} />
    </div>
  );
}

function Card({ task, onOpen, overlay }: { task: BoardTask; onOpen?: () => void; overlay?: boolean }) {
  const overdue = task.dueAt && new Date(task.dueAt) < new Date() && task.status !== "DONE" && task.status !== "CANCELLED";
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => e.key === "Enter" && onOpen?.()}
      className={cn("cursor-pointer rounded-xl border bg-card p-3 text-left transition-colors hover:border-white/15", overlay && "rotate-1 shadow-2xl")}
    >
      <div className="flex items-start gap-2">
        <p className={cn("flex-1 text-sm leading-snug", task.status === "DONE" && "text-muted-foreground line-through")}>{task.title}</p>
        {task.priority !== "NORMAL" && <StatusPill status={task.priority} label={LABELS.priority[task.priority]} />}
      </div>
      {task.category && <p className="mt-1.5 text-[11px] text-muted-foreground">{task.category}</p>}
      {task.progress > 0 && task.progress < 100 && (
        <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-brand" style={{ width: `${task.progress}%` }} /></div>
      )}
      <div className="mt-3 flex items-center gap-3 text-[11px] text-muted-foreground">
        {task.dueAt && <span className={cn("inline-flex items-center gap-1", overdue && "text-destructive")}><CalendarClock className="size-3" />{fmtDate(task.dueAt)}</span>}
        {task.comments.length > 0 && <span className="inline-flex items-center gap-1"><MessageSquare className="size-3" />{task.comments.length}</span>}
        {task.attachments.length > 0 && <span className="inline-flex items-center gap-1"><Paperclip className="size-3" />{task.attachments.length}</span>}
        <span className="ml-auto">{task.assignee && <UserAvatar userId={task.assignee.id} name={task.assignee.name} hasAvatar={task.assignee.hasAvatar} className="size-6 text-[9px]" />}</span>
      </div>
    </div>
  );
}

function TaskSheet({ task, newColumn, columns, users, categories, selfId, projectId, projects, onClose }: {
  task?: BoardTask; newColumn: string | null; columns: BoardColumn[]; users: { id: string; name: string }[]; categories: string[]; selfId: string;
  projectId: string | null; projects: BoardProject[]; onClose: () => void;
}) {
  const open = !!task || !!newColumn;
  const { run, pending } = useAction();
  const [comment, setComment] = useState("");
  const [uploading, setUploading] = useState(false);
  const router = useRouter();
  const editable = !task || task.canEdit;

  const upload = async (file: File) => {
    if (!task) return;
    setUploading(true);
    const fd = new FormData();
    fd.set("file", file);
    fd.set("target", "task");
    fd.set("targetId", task.id);
    const res = await fetch("/api/uploads", { method: "POST", body: fd });
    setUploading(false);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) toast.error(data.error ?? tt("Upload fehlgeschlagen"));
    else { toast.success(tt("Datei hochgeladen")); router.refresh(); }
  };

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full gap-0 overflow-y-auto p-0 sm:max-w-xl">
        <SheetHeader className="border-b p-5">
          <SheetTitle>{task ? tt("Aufgabe") : tt("Neue Aufgabe")}</SheetTitle>
          {task && <SheetDescription>{tt("Erstellt")} {fmtRelative(task.createdAt)}{task.creator ? tt(" von {0}", task.creator.name) : ""}</SheetDescription>}
        </SheetHeader>
        {open && (
          <form
            key={task?.id ?? `new-${newColumn}`}
            className="space-y-4 p-5"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const get = (k: string) => (String(fd.get(k) ?? "") || undefined);
              run(
                () => saveTask({
                  id: task?.id, title: String(fd.get("title")), description: get("description"), columnId: String(fd.get("columnId") ?? "") || undefined, priority: fd.get("priority") as never,
                  category: get("category"), dueAt: get("dueAt") ? new Date(`${get("dueAt")}T23:59`) : undefined, progress: Number(fd.get("progress") ?? 0), assigneeId: get("assigneeId"),
                  projectId: String(fd.get("projectId") ?? projectId ?? ""),
                }),
                { onSuccess: () => { if (!task) onClose(); } },
              );
            }}
          >
            <fieldset disabled={!editable} className="space-y-4">
              <FormRow label={tt("Titel *")}><Input name="title" required defaultValue={task?.title} /></FormRow>
              <FormRow label={tt("Beschreibung")}><Textarea name="description" rows={4} defaultValue={task?.description ?? ""} /></FormRow>
              <FormRow label={tt("Projekt")} hint={tt("Verschiebt die Aufgabe in einen anderen Reiter.")}>
                <NativeSelect name="projectId" defaultValue={projectId ?? ""}>
                  <option value="">{tt("Allgemein (ganzes Team)")}</option>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.visibility === "PRIVATE" ? "🔒 " : p.visibility === "SHARED" ? "👥 " : ""}{p.name}</option>)}
                </NativeSelect>
              </FormRow>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormRow label={tt("Spalte")}>
                  <NativeSelect name="columnId" defaultValue={task?.columnId ?? newColumn ?? columns[0]?.id}>
                    {columns.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </NativeSelect>
                </FormRow>
                <FormRow label={tt("Priorität")}>
                  <NativeSelect name="priority" defaultValue={task?.priority ?? "NORMAL"}>
                    {Object.entries(LABELS.priority).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </NativeSelect>
                </FormRow>
                <FormRow label={tt("Verantwortlich")}>
                  <NativeSelect name="assigneeId" defaultValue={task?.assignee?.id ?? (task ? "" : selfId)}>
                    <option value="">{tt("Niemand")}</option>
                    {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </NativeSelect>
                </FormRow>
                <FormRow label="Deadline"><Input type="date" name="dueAt" defaultValue={task?.dueAt?.slice(0, 10) ?? ""} /></FormRow>
                <FormRow label={tt("Kategorie")}>
                  <Input name="category" list="task-categories" defaultValue={task?.category ?? ""} placeholder="z. B. Discord, Website" />
                  <datalist id="task-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
                </FormRow>
                <FormRow label={tt("Fortschritt")}>
                  <div className="flex items-center gap-3">
                    <input type="range" name="progress" min={0} max={100} step={5} defaultValue={task?.progress ?? 0} className="flex-1 accent-white"
                      onChange={(e) => { const out = e.currentTarget.nextElementSibling; if (out) out.textContent = `${e.currentTarget.value}%`; }} />
                    <span className="nx-num w-10 text-right text-sm">{task?.progress ?? 0}%</span>
                  </div>
                </FormRow>
              </div>
            </fieldset>
            <div className="flex items-center gap-2">
              {editable && <Button type="submit" disabled={pending} className="rounded-full">{pending && <Loader2 className="animate-spin" />}{task ? tt("Speichern") : tt("Erstellen")}</Button>}
              {task?.canDelete && (
                <ConfirmDialogTrigger title={tt("Aufgabe löschen?")} description={tt("Kommentare und Anhänge werden ebenfalls gelöscht.")} confirmLabel={tt("Löschen")} onConfirm={() => run(() => deleteTask({ id: task.id }), { onSuccess: onClose })}>
                  <Button type="button" variant="ghost" className="ml-auto text-destructive"><Trash2 /> {tt("Löschen")}</Button>
                </ConfirmDialogTrigger>
              )}
            </div>
          </form>
        )}

        {task && (
          <>
            <div className="border-t p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-medium">{tt("Anhänge")}</h3>
                {task.canEdit && (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                    {uploading ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />} {tt("Hochladen")}
                    <input type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
                  </label>
                )}
              </div>
              {task.attachments.length === 0 ? <p className="text-xs text-muted-foreground">{tt("Keine Anhänge")}</p> : (
                <ul className="space-y-1.5">
                  {task.attachments.map((a) => (
                    <li key={a.id} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
                      <Paperclip className="size-3.5 text-muted-foreground" />
                      <a href={`/api/files/${a.id}`} target="_blank" rel="noreferrer" className="flex-1 truncate hover:text-brand">{a.filename}</a>
                      <span className="text-xs text-muted-foreground">{Math.ceil(a.size / 1024)} KB</span>
                      {a.canDelete && <button onClick={() => run(() => deleteTaskAttachment({ id: a.id }))} className="text-muted-foreground hover:text-destructive" aria-label={tt("Entfernen")}><Trash2 className="size-3.5" /></button>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="border-t p-5">
              <h3 className="mb-3 text-sm font-medium">{tt("Kommentare (")}{task.comments.length})</h3>
              <ul className="mb-4 space-y-3">
                {task.comments.map((c) => (
                  <li key={c.id} className="flex gap-3">
                    <UserAvatar userId={c.author?.id} name={c.author?.name ?? "?"} hasAvatar={c.author?.hasAvatar} className="size-7 text-[10px]" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs"><span className="font-medium">{c.author?.name ?? tt("Gelöscht")}</span><span className="text-muted-foreground">{fmtRelative(c.createdAt)}</span>
                        {c.canDelete && <button onClick={() => run(() => deleteTaskComment({ id: c.id }))} className="ml-auto text-muted-foreground/60 hover:text-destructive" aria-label={tt("Löschen")}><Trash2 className="size-3" /></button>}
                      </div>
                      <p className="mt-0.5 whitespace-pre-wrap text-sm">{c.content}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <form
                className="flex gap-2"
                onSubmit={(e) => { e.preventDefault(); if (comment.trim()) run(() => addTaskComment({ taskId: task.id, content: comment }), { onSuccess: () => setComment("") }); }}
              >
                <Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder={tt("Kommentar schreiben …")} />
                <Button type="submit" size="icon" disabled={pending || !comment.trim()} aria-label={tt("Senden")}><Send /></Button>
              </form>
            </div>
            <div className="border-t p-5 text-xs text-muted-foreground">
              Status: <Pill>{LABELS.taskStatus[task.status]}</Pill>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function ProjectTab({ active, onClick, label, count, color, icon, hint }: { active: boolean; onClick: () => void; label: string; count: number; color?: string; icon?: React.ReactNode; hint: string }) {
  return (
    <button type="button" role="tab" aria-selected={active} title={hint} onClick={onClick}
      className={cn("inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm transition-colors", active ? "mv-accent border-transparent" : "border-white/10 text-muted-foreground hover:border-white/25 hover:text-foreground")}>
      {color && <span className="size-2 rounded-full" style={{ background: color }} />}
      {icon}
      <span className="max-w-[180px] truncate">{label}</span>
      <span className={cn("nx-num text-xs", active ? "opacity-70" : "text-muted-foreground/70")}>{count}</span>
    </button>
  );
}

function ColumnMenu({ column, manage, count }: { column: BoardColumn; manage: ColumnManage; count: number }) {
  const [open, setOpen] = useState(false);
  const item = "flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-white/[0.06] disabled:opacity-40";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className="rounded-md p-1 text-muted-foreground hover:bg-white/5 hover:text-foreground" aria-label={tt("Spalte „{0}“ bearbeiten", column.title)}><MoreHorizontal className="size-4" /></button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56 border-white/10 bg-[#0c0c0e] p-1.5 shadow-2xl">
        <button type="button" className={item} onClick={() => { setOpen(false); manage.edit(); }}><Pencil className="size-3.5" /> {tt("Umbenennen / Art ändern")}</button>
        <button type="button" className={item} disabled={!manage.left} onClick={() => { setOpen(false); manage.left?.(); }}><ChevronLeft className="size-3.5" /> {tt("Nach links")}</button>
        <button type="button" className={item} disabled={!manage.right} onClick={() => { setOpen(false); manage.right?.(); }}><ChevronRight className="size-3.5" /> {tt("Nach rechts")}</button>
        {manage.remove && (
          <ConfirmDialogTrigger
            title={tt("Spalte „{0}“ löschen?", column.title)}
            description={count ? tt("Die {0} Aufgabe(n) darin werden in eine andere Spalte verschoben, nicht gelöscht.", count) : tt("Die Spalte ist leer.")}
            confirmLabel={tt("Spalte löschen")}
            onConfirm={() => { setOpen(false); manage.remove?.(); }}
          >
            <button type="button" className={cn(item, "text-destructive")}><Trash2 className="size-3.5" /> {tt("Spalte löschen")}</button>
          </ConfirmDialogTrigger>
        )}
      </PopoverContent>
    </Popover>
  );
}

function ColumnDialog({ column, projectId, onClose }: { column: BoardColumn | null; projectId: string | null; onClose: () => void }) {
  const { run, pending } = useAction();
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{column ? tt("Spalte bearbeiten") : tt("Neue Spalte")}</SheetTitle>
          <SheetDescription>{tt("Die Art bestimmt, wie Aufgaben in dieser Spalte zählen – z. B. „Erledigt“ für abgeschlossene Aufgaben.")}</SheetDescription>
        </SheetHeader>
        <form
          className="space-y-4 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            run(() => saveColumn({ id: column?.id, projectId, title: String(fd.get("title") ?? ""), status: fd.get("status") as Status }), { onSuccess: onClose });
          }}
        >
          <FormRow label={tt("Überschrift *")}><Input name="title" required maxLength={40} defaultValue={column?.title ?? ""} placeholder="z. B. Review, Testphase, Backlog" autoFocus /></FormRow>
          <FormRow label={tt("Art der Spalte")}>
            <NativeSelect name="status" defaultValue={column?.status ?? "OPEN"}>
              {COLUMNS.map((c) => <option key={c} value={c}>{KIND_LABEL[c]}</option>)}
            </NativeSelect>
          </FormRow>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>{tt("Abbrechen")}</Button>
            <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />}{column ? tt("Speichern") : tt("Spalte anlegen")}</Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
