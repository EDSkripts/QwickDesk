"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
import { useRouter } from "next/navigation";
import { Copy, KeyRound, LogOut, MoreHorizontal, Pencil, Plus, Trash2, UserCheck, UserMinus, UserX } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { FormDialog, FormRow, NativeSelect } from "@/components/common/form";
import { formObject, useAction } from "@/components/common/use-action";
import { LABELS } from "@/lib/format";
import { EditMemberDialog, type MemberFormValues, type Option } from "../member-form";
import { addMemberRecord, adminResetPassword, adminRevokeSessions, deleteMember, deleteMemberRecord, setMemberStatus } from "../actions";

export function MemberActions({ memberId, status, canManage, canUsers, roles, departments, values }: {
  memberId: string; status: string; canManage: boolean; canUsers: boolean; roles: Option[]; departments: Option[]; values: MemberFormValues;
}) {
  const router = useRouter();
  const { run, pending } = useAction();
  const [edit, setEdit] = useState(false);
  const [del, setDel] = useState(false);
  const [link, setLink] = useState<string | null>(null);

  return (
    <div className="flex gap-2">
      {canManage && (
        <Button variant="outline" className="rounded-full" onClick={() => setEdit(true)}>
          <Pencil /> {t("Bearbeiten")}
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" className="rounded-full" aria-label={t("Weitere Aktionen")}><MoreHorizontal /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {canManage && status !== "ACTIVE" && (
            <DropdownMenuItem onSelect={() => run(() => setMemberStatus({ memberId, status: "ACTIVE" }))}><UserCheck /> {t("Reaktivieren")}</DropdownMenuItem>
          )}
          {canManage && status === "ACTIVE" && (
            <DropdownMenuItem onSelect={() => run(() => setMemberStatus({ memberId, status: "INACTIVE" }))}><UserMinus /> {t("Deaktivieren")}</DropdownMenuItem>
          )}
          {canManage && status !== "LEFT" && (
            <DropdownMenuItem onSelect={() => run(() => setMemberStatus({ memberId, status: "LEFT" }))}><UserX /> {t("Aus Team entfernen")}</DropdownMenuItem>
          )}
          {canUsers && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => run(() => adminResetPassword({ memberId }), { refresh: false, onSuccess: (r) => r.ok && setLink((r.data as { link: string }).link) })}
              >
                <KeyRound /> {t("Passwort-Link erstellen")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => run(() => adminRevokeSessions({ memberId }))}><LogOut /> {t("Alle Sessions beenden")}</DropdownMenuItem>
            </>
          )}
          {canManage && canUsers && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setDel(true)}><Trash2 /> {t("Endgültig löschen")}</DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <EditMemberDialog open={edit} onOpenChange={setEdit} roles={roles} departments={departments} values={values} />

      <FormDialog
        open={del}
        onOpenChange={setDel}
        destructive
        title={t("Mitglied endgültig löschen?")}
        description={t("Konto, Profil und personenbezogene Einträge werden gelöscht (DSGVO). Protokolle bleiben anonymisiert erhalten. Tippe LÖSCHEN zur Bestätigung.")}
        submitLabel={t("Endgültig löschen")}
        pending={pending}
        onSubmit={(fd) => run(() => deleteMember({ memberId, confirm: String(fd.get("confirm")) as "LÖSCHEN" }), { onSuccess: () => router.push("/team") })}
      >
        <Input name="confirm" placeholder={t("LÖSCHEN")} autoComplete="off" />
      </FormDialog>

      <Dialog open={!!link} onOpenChange={() => setLink(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Passwort-Link")}</DialogTitle>
            <DialogDescription>{t("Einmalig verwendbar, 24 Stunden gültig. Nur über einen sicheren Kanal weitergeben.")}</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Input readOnly value={link ?? ""} className="font-mono text-xs" />
            <Button variant="outline" onClick={() => { navigator.clipboard.writeText(link ?? ""); toast.success(t("Kopiert")); }}><Copy /></Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function RecordForm({ memberId }: { memberId: string }) {
  const [open, setOpen] = useState(false);
  const { run, pending } = useAction();
  return (
    <>
      <Button size="sm" variant="outline" className="rounded-full" onClick={() => setOpen(true)}><Plus /> {t("Eintrag")}</Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={t("Eintrag dokumentieren")}
        pending={pending}
        onSubmit={(fd) => run(() => addMemberRecord({ ...(formObject(fd) as object), memberId } as never), { success: t("Gespeichert"), onSuccess: () => setOpen(false) })}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormRow label={t("Art")}>
            <NativeSelect name="type" defaultValue="FEEDBACK">
              {Object.entries(LABELS.recordType).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </NativeSelect>
          </FormRow>
          <FormRow label={t("Datum")}><Input type="date" name="occurredAt" defaultValue={new Date().toISOString().slice(0, 10)} /></FormRow>
        </div>
        <FormRow label={t("Titel *")}><Input name="title" required /></FormRow>
        <FormRow label="Details"><Textarea name="content" rows={4} /></FormRow>
        <FormRow label={t("Bewertung (optional, 1–5)")}>
          <NativeSelect name="rating" defaultValue="">
            <option value="">{t("Keine")}</option>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{"★".repeat(n)}</option>)}
          </NativeSelect>
        </FormRow>
        <p className="text-xs text-muted-foreground">{t("Rollenwechsel bitte über „Bearbeiten“ → Teamrolle vornehmen – die Beförderung wird dann automatisch dokumentiert.")}</p>
      </FormDialog>
    </>
  );
}

export function RecordDelete({ id }: { id: string }) {
  const { run, pending } = useAction();
  return (
    <button
      disabled={pending}
      onClick={() => confirm(t("Eintrag wirklich löschen?")) && run(() => deleteMemberRecord({ id }))}
      className="text-muted-foreground/60 transition-colors hover:text-destructive"
      aria-label={t("Eintrag löschen")}
    >
      <Trash2 className="size-3.5" />
    </button>
  );
}
