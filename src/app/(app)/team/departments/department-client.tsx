"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
import { Check, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialogTrigger, FormDialog, FormRow } from "@/components/common/form";
import { cn } from "@/lib/utils";
import { formObject, useAction } from "@/components/common/use-action";
import { deleteDepartment, saveDepartment } from "./actions";

type Dep = { id: string; name: string; description: string | null; color: string; leadIds: string[] };

export function DepartmentDialog({ leads, value }: { leads: { id: string; name: string }[]; value?: Dep }) {
  const [open, setOpen] = useState(false);
  const [leadIds, setLeadIds] = useState<string[]>(value?.leadIds ?? []);
  const [q, setQ] = useState("");
  const { run, pending } = useAction();
  const toggle = (id: string) => setLeadIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const shown = leads.filter((l) => l.name.toLowerCase().includes(q.trim().toLowerCase()));
  const openDialog = () => { setLeadIds(value?.leadIds ?? []); setQ(""); setOpen(true); };
  return (
    <>
      {value ? (
        <Button size="icon-sm" variant="ghost" onClick={openDialog} aria-label={t("Bearbeiten")}><Pencil /></Button>
      ) : (
        <Button className="rounded-full" onClick={openDialog}><Plus /> {t("Abteilung")}</Button>
      )}
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={value ? t("Abteilung bearbeiten") : t("Neue Abteilung")}
        pending={pending}
        onSubmit={(fd) => run(() => saveDepartment({ ...(formObject(fd) as object), id: value?.id, leadIds } as never), { onSuccess: () => setOpen(false) })}
      >
        <FormRow label="Name *"><Input name="name" required defaultValue={value?.name} /></FormRow>
        <FormRow label={t("Beschreibung")}><Textarea name="description" rows={3} defaultValue={value?.description ?? ""} /></FormRow>
        <FormRow label={t("Farbe")}><Input type="color" name="color" defaultValue={value?.color ?? "#3b82f6"} className="h-9 w-[120px] p-1" /></FormRow>
        <FormRow label={t("Leitung{0}", leadIds.length ? t(" ({0} ausgewählt)", leadIds.length) : "")} hint={t("Eine Abteilung kann von mehreren Personen gemeinsam geleitet werden.")}>
          <div className="rounded-lg border">
            {leads.length > 6 && (
              <div className="flex items-center gap-2 border-b px-2.5">
                <Search className="size-3.5 text-muted-foreground" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Mitglied suchen …")} className="h-9 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
              </div>
            )}
            <div role="group" aria-label={t("Leitung auswählen")} className="max-h-48 overflow-y-auto p-1">
              {shown.length === 0 && <p className="px-2 py-3 text-center text-xs text-muted-foreground">{t("Keine Treffer")}</p>}
              {shown.map((l) => {
                const on = leadIds.includes(l.id);
                return (
                  <button
                    key={l.id} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(l.id)}
                    className={cn("flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted/60", on && "bg-muted/40")}
                  >
                    <span className={cn("grid size-4 shrink-0 place-items-center rounded border", on ? "border-primary bg-primary text-primary-foreground" : "border-input")}>
                      {on && <Check className="size-3" />}
                    </span>
                    {l.name}
                  </button>
                );
              })}
            </div>
          </div>
        </FormRow>
      </FormDialog>
    </>
  );
}

export function DepartmentDelete({ id, name }: { id: string; name: string }) {
  const { run, pending } = useAction();
  return (
    <ConfirmDialogTrigger
      title={t("„{0}“ löschen?", name)}
      description={t("Mitglieder bleiben erhalten, verlieren aber die Zuordnung zu dieser Abteilung.")}
      confirmLabel={t("Löschen")}
      pending={pending}
      onConfirm={() => run(() => deleteDepartment({ id }))}
    >
      <Button size="icon-sm" variant="ghost" aria-label={t("Löschen")}><Trash2 /></Button>
    </ConfirmDialogTrigger>
  );
}
