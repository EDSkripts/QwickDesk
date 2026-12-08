"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialogTrigger, FormDialog, FormRow, NativeSelect } from "@/components/common/form";
import { formObject, useAction } from "@/components/common/use-action";
import { deleteDepartment, saveDepartment } from "./actions";

type Dep = { id: string; name: string; description: string | null; color: string; leadId: string | null };

export function DepartmentDialog({ leads, value }: { leads: { id: string; name: string }[]; value?: Dep }) {
  const [open, setOpen] = useState(false);
  const { run, pending } = useAction();
  return (
    <>
      {value ? (
        <Button size="icon-sm" variant="ghost" onClick={() => setOpen(true)} aria-label="Bearbeiten"><Pencil /></Button>
      ) : (
        <Button className="rounded-full" onClick={() => setOpen(true)}><Plus /> Abteilung</Button>
      )}
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={value ? "Abteilung bearbeiten" : "Neue Abteilung"}
        pending={pending}
        onSubmit={(fd) => run(() => saveDepartment({ ...(formObject(fd) as object), id: value?.id } as never), { onSuccess: () => setOpen(false) })}
      >
        <FormRow label="Name *"><Input name="name" required defaultValue={value?.name} /></FormRow>
        <FormRow label="Beschreibung"><Textarea name="description" rows={3} defaultValue={value?.description ?? ""} /></FormRow>
        <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
          <FormRow label="Leitung">
            <NativeSelect name="leadId" defaultValue={value?.leadId ?? ""}>
              <option value="">Keine</option>
              {leads.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </NativeSelect>
          </FormRow>
          <FormRow label="Farbe"><Input type="color" name="color" defaultValue={value?.color ?? "#3b82f6"} className="h-9 p-1" /></FormRow>
        </div>
      </FormDialog>
    </>
  );
}

export function DepartmentDelete({ id, name }: { id: string; name: string }) {
  const { run, pending } = useAction();
  return (
    <ConfirmDialogTrigger
      title={`„${name}“ löschen?`}
      description="Mitglieder bleiben erhalten, verlieren aber die Zuordnung zu dieser Abteilung."
      confirmLabel="Löschen"
      pending={pending}
      onConfirm={() => run(() => deleteDepartment({ id }))}
    >
      <Button size="icon-sm" variant="ghost" aria-label="Löschen"><Trash2 /></Button>
    </ConfirmDialogTrigger>
  );
}
