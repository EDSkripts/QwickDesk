"use client";

import { useState } from "react";
import { Copy, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormDialog, FormRow, NativeSelect } from "@/components/common/form";
import { formObject, useAction } from "@/components/common/use-action";
import { createMember, updateMember } from "./actions";

export type Option = { id: string; name: string };
export type MemberFormValues = {
  memberId: string; username: string; email: string; firstName: string | null; lastName: string | null; discordId: string | null;
  roleId: string; departmentId: string | null; status: string; joinedAt: string; responsibilities: string | null; notes: string | null;
  internalInfo: string | null; loginEnabled: boolean;
};

function Fields({ roles, departments, v, isNew }: { roles: Option[]; departments: Option[]; v?: MemberFormValues; isNew?: boolean }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormRow label="Vorname"><Input name="firstName" defaultValue={v?.firstName ?? ""} /></FormRow>
        <FormRow label="Nachname"><Input name="lastName" defaultValue={v?.lastName ?? ""} /></FormRow>
        <FormRow label="Benutzername *"><Input name="username" required defaultValue={v?.username} /></FormRow>
        <FormRow label="E-Mail *"><Input name="email" type="email" required defaultValue={v?.email} /></FormRow>
        <FormRow label="Discord-ID" hint="Rechtsklick auf Nutzer → ID kopieren (Entwicklermodus)"><Input name="discordId" inputMode="numeric" defaultValue={v?.discordId ?? ""} /></FormRow>
        <FormRow label="Eintrittsdatum"><Input name="joinedAt" type="date" defaultValue={v?.joinedAt ?? new Date().toISOString().slice(0, 10)} /></FormRow>
        <FormRow label="Teamrolle *">
          <NativeSelect name="roleId" required defaultValue={v?.roleId ?? ""}>
            <option value="" disabled>Rolle wählen</option>
            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </NativeSelect>
        </FormRow>
        <FormRow label="Abteilung">
          <NativeSelect name="departmentId" defaultValue={v?.departmentId ?? ""}>
            <option value="">Keine</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </NativeSelect>
        </FormRow>
        <FormRow label="Status">
          <NativeSelect name="status" defaultValue={v?.status ?? "ACTIVE"}>
            <option value="ACTIVE">Aktiv</option>
            <option value="AWAY">Abwesend</option>
            <option value="INACTIVE">Inaktiv</option>
            <option value="LEFT">Ausgetreten</option>
          </NativeSelect>
        </FormRow>
        <FormRow label="Web-Login">
          <NativeSelect name="loginEnabled" defaultValue={v ? String(v.loginEnabled) : "true"}>
            <option value="true">Erlaubt</option>
            <option value="false">Kein Login (nur Discord/Verwaltung)</option>
          </NativeSelect>
        </FormRow>
      </div>
      {isNew && (
        <FormRow label="Startpasswort (optional)" hint="Leer lassen, um einen einmaligen Link zum Festlegen des Passworts zu erzeugen.">
          <Input name="password" type="password" autoComplete="new-password" />
        </FormRow>
      )}
      <FormRow label="Zuständigkeiten"><Textarea name="responsibilities" rows={2} defaultValue={v?.responsibilities ?? ""} /></FormRow>
      <FormRow label="Notizen"><Textarea name="notes" rows={2} defaultValue={v?.notes ?? ""} /></FormRow>
      <FormRow label="Interne Informationen" hint="Nur für Personen mit „Interne Notizen & Infos sehen“ sichtbar."><Textarea name="internalInfo" rows={2} defaultValue={v?.internalInfo ?? ""} /></FormRow>
    </>
  );
}

function toInput(fd: FormData) {
  const o = formObject(fd);
  return { ...o, loginEnabled: o.loginEnabled !== "false" } as never;
}

export function CreateMemberButton({ roles, departments }: { roles: Option[]; departments: Option[] }) {
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const { run, pending } = useAction();
  return (
    <>
      <Button onClick={() => setOpen(true)} className="rounded-full">
        <Plus /> Mitglied hinzufügen
      </Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        wide
        title="Teammitglied hinzufügen"
        description="Legt ein Profil und ein Benutzerkonto an. Eine öffentliche Registrierung gibt es nicht."
        pending={pending}
        submitLabel="Anlegen"
        onSubmit={(fd) =>
          run(() => createMember(toInput(fd)), {
            onSuccess: (r) => {
              setOpen(false);
              const d = r.ok ? (r.data as { setupLink?: string } | undefined) : undefined;
              if (d?.setupLink) setLink(d.setupLink);
            },
          })
        }
      >
        <Fields roles={roles} departments={departments} isNew />
      </FormDialog>
      <Dialog open={!!link} onOpenChange={() => setLink(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Einladungslink</DialogTitle>
            <DialogDescription>Sende diesen Link sicher an das neue Mitglied. Er ist 7 Tage gültig und nur einmal verwendbar.</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Input readOnly value={link ?? ""} className="font-mono text-xs" />
            <Button variant="outline" onClick={() => { navigator.clipboard.writeText(link ?? ""); toast.success("Kopiert"); }}>
              <Copy />
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function EditMemberDialog({ roles, departments, values, open, onOpenChange }: { roles: Option[]; departments: Option[]; values: MemberFormValues; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { run, pending } = useAction();
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      wide
      title="Profil bearbeiten"
      pending={pending}
      onSubmit={(fd) => run(() => updateMember({ ...(toInput(fd) as object), memberId: values.memberId } as never), { onSuccess: () => onOpenChange(false) })}
    >
      <Fields roles={roles} departments={departments} v={values} />
    </FormDialog>
  );
}
