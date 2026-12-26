"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
import { Check, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormDialog, FormRow, NativeSelect } from "@/components/common/form";
import { formObject, useAction } from "@/components/common/use-action";
import { cancelAbsence, requestAbsence, reviewAbsence } from "./actions";

export function AbsenceRequestButton({ members, selfId }: { members: { id: string; name: string }[]; selfId: string }) {
  const [open, setOpen] = useState(false);
  const { run, pending } = useAction();
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <Button className="rounded-full" onClick={() => setOpen(true)}><Plus /> {t("Abwesenheit eintragen")}</Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={t("Abwesenheit eintragen")}
        description={t("Urlaub wird zur Genehmigung eingereicht. Krankmeldungen gelten sofort.")}
        pending={pending}
        submitLabel={t("Absenden")}
        onSubmit={(fd) => run(() => requestAbsence(formObject(fd) as never), { onSuccess: () => setOpen(false) })}
      >
        {members.length > 0 && (
          <FormRow label={t("Für")}>
            <NativeSelect name="userId" defaultValue={selfId}>
              {members.map((m) => <option key={m.id} value={m.id}>{m.id === selfId ? `${m.name} (ich)` : m.name}</option>)}
            </NativeSelect>
          </FormRow>
        )}
        <FormRow label={t("Art")}>
          <NativeSelect name="type" defaultValue="VACATION">
            <option value="VACATION">{t("Urlaub beantragen")}</option>
            <option value="SICK">{t("Krankheit melden")}</option>
            <option value="OTHER">{t("Sonstige Abwesenheit")}</option>
          </NativeSelect>
        </FormRow>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormRow label={t("Von")}><Input type="date" name="startDate" defaultValue={today} required /></FormRow>
          <FormRow label={t("Bis")}><Input type="date" name="endDate" defaultValue={today} required /></FormRow>
        </div>
        <FormRow label={t("Grund / Hinweis (optional)")} hint={t("Keine Gesundheitsdaten angeben – „krank“ genügt.")}><Textarea name="reason" rows={2} /></FormRow>
      </FormDialog>
    </>
  );
}

export function AbsenceReview({ id }: { id: string }) {
  const { run, pending } = useAction();
  return (
    <>
      <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => reviewAbsence({ id, decision: "APPROVED" }))}><Check /> {t("Genehmigen")}</Button>
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => {
        const note = prompt(t("Begründung (optional):")) ?? undefined;
        run(() => reviewAbsence({ id, decision: "REJECTED", note }));
      }}>{t("Ablehnen")}</Button>
    </>
  );
}

export function AbsenceCancel({ id }: { id: string }) {
  const { run, pending } = useAction();
  return (
    <Button size="icon-sm" variant="ghost" disabled={pending} aria-label={t("Stornieren")} onClick={() => confirm(t("Abwesenheit stornieren?")) && run(() => cancelAbsence({ id }))}>
      <X />
    </Button>
  );
}
