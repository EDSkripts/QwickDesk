"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
import { Lock, Search, Trash2, Users, UsersRound } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ConfirmDialogTrigger, FormDialog, FormRow } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { cn } from "@/lib/utils";
import { PROJECT_VISIBILITY } from "@/lib/task-projects";
import { deleteProject, saveProject } from "./actions";
import type { BoardProject } from "./task-board";

const COLORS = ["#ffffff", "#5eead4", "#8b5cf6", "#60a5fa", "#34d399", "#f472b6", "#e6d47a", "#e5484d"];
type Vis = keyof typeof PROJECT_VISIBILITY;
const VIS_ICON: Record<Vis, React.ReactNode> = { TEAM: <UsersRound className="size-4" />, PRIVATE: <Lock className="size-4" />, SHARED: <Users className="size-4" /> };
const VIS_HINT: Record<Vis, string> = {
  get TEAM() { return t("Alle im Team sehen den Reiter und seine Aufgaben."); },
  get PRIVATE() { return t("Nur du siehst den Reiter – auch Admins nicht."); },
  get SHARED() { return t("Nur du und die ausgewählten Personen sehen den Reiter."); },
};

/** Projekt (= eigener Reiter) anlegen oder bearbeiten */
export function ProjectDialog({ project, users, selfId, onClose, onSaved, onDeleted }: {
  project: BoardProject | null; users: { id: string; name: string }[]; selfId: string;
  onClose: () => void; onSaved: (id?: string) => void; onDeleted: () => void;
}) {
  const { run, pending } = useAction();
  const del = useAction();
  const [color, setColor] = useState(project?.color ?? COLORS[1]);
  const [visibility, setVisibility] = useState<Vis>(project?.visibility ?? "TEAM");
  const [members, setMembers] = useState<Set<string>>(new Set(project?.memberIds ?? []));
  const [q, setQ] = useState("");
  const ownerId = project?.ownerId ?? selfId;
  const others = users.filter((u) => u.id !== ownerId && u.name.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={project ? t("Projekt bearbeiten") : t("Neues Projekt")}
      description={t("Jedes Projekt ist ein eigener Reiter – die Aufgaben darin vermischen sich nicht mit anderen.")}
      pending={pending}
      submitLabel={project ? t("Speichern") : t("Anlegen")}
      onSubmit={(fd) =>
        run(
          () => saveProject({ id: project?.id, name: String(fd.get("name") ?? ""), color, visibility, memberIds: [...members] }),
          { onSuccess: (r) => onSaved((r as { data?: { id?: string } } | undefined)?.data?.id) },
        )
      }
    >
      <FormRow label="Name *"><Input name="name" required maxLength={60} defaultValue={project?.name} placeholder={t("z. B. MLO Hafen, Release 2.0, Mein Kram")} autoFocus /></FormRow>

      <FormRow label={t("Farbe")}>
        <div className="flex flex-wrap gap-2">
          {COLORS.map((c) => (
            <button key={c} type="button" aria-label={t("Farbe {0}", c)} onClick={() => setColor(c)}
              className={cn("size-7 rounded-full border border-white/15 transition-transform", color === c && "scale-110 ring-2 ring-white/70 ring-offset-2 ring-offset-background")}
              style={{ background: c }} />
          ))}
        </div>
      </FormRow>

      <FormRow label={t("Wer sieht das Projekt?")}>
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup">
          {(Object.keys(PROJECT_VISIBILITY) as Vis[]).map((v) => (
            <button key={v} type="button" role="radio" aria-checked={visibility === v} onClick={() => setVisibility(v)}
              className={cn("flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors", visibility === v ? "mv-accent border-transparent" : "border-white/10 text-muted-foreground hover:border-white/25 hover:text-foreground")}>
              {VIS_ICON[v]} {PROJECT_VISIBILITY[v]}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">{VIS_HINT[visibility]}</p>
      </FormRow>

      {visibility === "SHARED" && (
        <FormRow label={t("Geteilt mit ({0})", members.size)}>
          <div className="rounded-xl border border-white/10">
            <div className="flex items-center gap-2 border-b border-white/[0.06] px-3">
              <Search className="size-3.5 text-muted-foreground" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Person suchen …")} aria-label={t("Person suchen")} className="h-9 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
            </div>
            <div className="nx-scroll max-h-52 overflow-y-auto p-1">
              {others.map((u) => {
                const on = members.has(u.id);
                return (
                  <label key={u.id} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-white/[0.05]">
                    <input type="checkbox" checked={on} className="accent-[var(--accent-from)]"
                      onChange={() => setMembers((s) => { const n = new Set(s); if (on) n.delete(u.id); else n.add(u.id); return n; })} />
                    {u.name}
                  </label>
                );
              })}
              {!others.length && <p className="px-2 py-3 text-center text-xs text-muted-foreground">{t("Niemand gefunden.")}</p>}
            </div>
          </div>
        </FormRow>
      )}

      {project?.canManage && (
        <div className="flex justify-start border-t border-white/[0.06] pt-4">
          <ConfirmDialogTrigger
            title={t("Projekt löschen?")}
            description={t("„{0}“ und alle Aufgaben darin (inkl. Kommentare und Anhänge) werden endgültig gelöscht.", project.name)}
            confirmLabel={t("Endgültig löschen")}
            onConfirm={() => del.run(() => deleteProject({ id: project.id }), { onSuccess: onDeleted })}
          >
            <button type="button" className="inline-flex items-center gap-1.5 text-sm text-destructive hover:underline" disabled={del.pending}>
              <Trash2 className="size-3.5" /> {t("Projekt löschen")}
            </button>
          </ConfirmDialogTrigger>
        </div>
      )}
    </FormDialog>
  );
}
