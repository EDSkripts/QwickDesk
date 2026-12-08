"use client";

import { useState } from "react";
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
      <Button className="rounded-full" onClick={() => setOpen(true)}><Plus /> Abwesenheit eintragen</Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Abwesenheit eintragen"
        description="Urlaub wird zur Genehmigung eingereicht. Krankmeldungen gelten sofort."
        pending={pending}
        submitLabel="Absenden"
        onSubmit={(fd) => run(() => requestAbsence(formObject(fd) as never), { onSuccess: () => setOpen(false) })}
      >
        {members.length > 0 && (
          <FormRow label="Für">
            <NativeSelect name="userId" defaultValue={selfId}>
              {members.map((m) => <option key={m.id} value={m.id}>{m.id === selfId ? `${m.name} (ich)` : m.name}</option>)}
            </NativeSelect>
          </FormRow>
        )}
        <FormRow label="Art">
          <NativeSelect name="type" defaultValue="VACATION">
            <option value="VACATION">Urlaub beantragen</option>
            <option value="SICK">Krankheit melden</option>
            <option value="OTHER">Sonstige Abwesenheit</option>
          </NativeSelect>
        </FormRow>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormRow label="Von"><Input type="date" name="startDate" defaultValue={today} required /></FormRow>
          <FormRow label="Bis"><Input type="date" name="endDate" defaultValue={today} required /></FormRow>
        </div>
        <FormRow label="Grund / Hinweis (optional)" hint="Keine Gesundheitsdaten angeben – „krank“ genügt."><Textarea name="reason" rows={2} /></FormRow>
      </FormDialog>
    </>
  );
}

export function AbsenceReview({ id }: { id: string }) {
  const { run, pending } = useAction();
  return (
    <>
      <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => reviewAbsence({ id, decision: "APPROVED" }))}><Check /> Genehmigen</Button>
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => {
        const note = prompt("Begründung (optional):") ?? undefined;
        run(() => reviewAbsence({ id, decision: "REJECTED", note }));
      }}>Ablehnen</Button>
    </>
  );
}

export function AbsenceCancel({ id }: { id: string }) {
  const { run, pending } = useAction();
  return (
    <Button size="icon-sm" variant="ghost" disabled={pending} aria-label="Stornieren" onClick={() => confirm("Abwesenheit stornieren?") && run(() => cancelAbsence({ id }))}>
      <X />
    </Button>
  );
}
