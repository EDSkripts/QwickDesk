"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialogTrigger, FormDialog, FormRow, NativeSelect } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { createModAction, revokeCase } from "./actions";

const TYPES = { WARN: "Verwarnen", TIMEOUT: "Timeout", KICK: "Kicken", BAN: "Bannen", UNTIMEOUT: "Timeout aufheben", UNBAN: "Entbannen", NOTE: "Notiz hinzufügen" } as const;

export function NewActionButton() {
  const { run, pending } = useAction();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<keyof typeof TYPES>("WARN");
  return (
    <>
      <Button onClick={() => setOpen(true)}><Plus /> Maßnahme</Button>
      <FormDialog open={open} onOpenChange={setOpen} title="Moderations-Maßnahme" pending={pending}
        onSubmit={(fd) => run(() => createModAction({ targetId: String(fd.get("targetId") ?? ""), type, reason: String(fd.get("reason") ?? ""), durationMin: Number(fd.get("durationMin") ?? 60) }), { onSuccess: () => setOpen(false) })}>
        <FormRow label="Discord-Nutzer-ID" htmlFor="targetId" hint="Rechtsklick auf den Nutzer → „ID kopieren“ (Entwicklermodus)"><Input id="targetId" name="targetId" required inputMode="numeric" pattern="\d{17,20}" /></FormRow>
        <FormRow label="Maßnahme"><NativeSelect value={type} onChange={(e) => setType(e.target.value as keyof typeof TYPES)}>{Object.entries(TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</NativeSelect></FormRow>
        {type === "TIMEOUT" && <FormRow label="Dauer in Minuten (max. 28 Tage)" htmlFor="durationMin"><Input id="durationMin" name="durationMin" type="number" min={1} max={40320} defaultValue={60} /></FormRow>}
        <FormRow label="Grund" htmlFor="reason"><Textarea id="reason" name="reason" required minLength={2} maxLength={500} rows={3} /></FormRow>
      </FormDialog>
    </>
  );
}

export function RevokeButton({ id, number }: { id: string; number: number }) {
  const { run, pending } = useAction();
  return (
    <ConfirmDialogTrigger title={`Fall #${number} aufheben?`} description="Banns und laufende Timeouts werden in Discord aufgehoben; Verwarnungen zählen nicht mehr." pending={pending} onConfirm={() => run(() => revokeCase({ id }))}>
      <Button size="xs" variant="ghost">Aufheben</Button>
    </ConfirmDialogTrigger>
  );
}
