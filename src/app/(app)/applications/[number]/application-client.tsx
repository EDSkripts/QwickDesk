"use client";

import { useState } from "react";
import { BadgeCheck, BadgeX, CalendarPlus, EyeOff, Hourglass, LifeBuoy, Pause, StickyNote, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormDialog, FormRow, NativeSelect } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { Field, Panel } from "@/components/common/page";
import { LABELS } from "@/lib/format";
import {
  addApplicationNoteAction, anonymizeApplicationAction, openApplicantTicket, assignApplicationAction, deleteApplication, scheduleInterview, setApplicationStatusAction,
} from "../actions";

type Status = "NEW" | "IN_REVIEW" | "INTERVIEW" | "ACCEPTED" | "REJECTED" | "ON_HOLD";

export function ApplicationNotes({ applicationId, canAdd }: { applicationId: string; canAdd: boolean }) {
  const [text, setText] = useState("");
  const { run, pending } = useAction();
  if (!canAdd) return null;
  return (
    <div className="space-y-2">
      <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={4000} placeholder="Interne Notiz oder Bewertung – nur für das Team sichtbar" />
      <Button size="sm" variant="secondary" disabled={pending || !text.trim()} onClick={() => run(() => addApplicationNoteAction({ applicationId, content: text }), { onSuccess: () => setText("") })}>
        <StickyNote /> Notiz speichern
      </Button>
    </div>
  );
}

export function ApplicationSidebar({ app, staff, perms }: {
  app: { id: string; number: number; status: Status; assigneeId: string | null; anonymized: boolean; discordId: string | null };
  staff: { id: string; name: string }[];
  perms: { edit: boolean; decide: boolean; ticket: boolean };
}) {
  const { run, pending } = useAction();
  const router = useRouter();
  const [decision, setDecision] = useState<"ACCEPTED" | "REJECTED" | null>(null);
  const [interview, setInterview] = useState(false);
  const [del, setDel] = useState(false);
  const final = app.status === "ACCEPTED" || app.status === "REJECTED";
  const setStatus = (status: Status) => run(() => setApplicationStatusAction({ applicationId: app.id, status }));

  if (app.anonymized) {
    return <Panel title="Bearbeitung"><p className="text-sm text-muted-foreground">Anonymisierte Bewerbungen können nicht mehr bearbeitet werden.</p></Panel>;
  }

  return (
    <Panel title="Bearbeitung">
      <div className="space-y-4">
        {perms.decide && !final && (
          <div className="grid grid-cols-2 gap-2">
            <Button className="bg-success text-black hover:bg-success/90" disabled={pending} onClick={() => setDecision("ACCEPTED")}><BadgeCheck /> Annehmen</Button>
            <Button variant="destructive" disabled={pending} onClick={() => setDecision("REJECTED")}><BadgeX /> Ablehnen</Button>
          </div>
        )}
        {perms.edit && !final && (
          <div className="grid gap-2">
            {app.status !== "IN_REVIEW" && <Button variant="secondary" disabled={pending} onClick={() => setStatus("IN_REVIEW")}><Hourglass /> In Prüfung</Button>}
            <Button variant="secondary" disabled={pending} onClick={() => setInterview(true)}><CalendarPlus /> Gespräch planen</Button>
            {app.status !== "ON_HOLD" && <Button variant="ghost" disabled={pending} onClick={() => setStatus("ON_HOLD")}><Pause /> Zurückstellen</Button>}
          </div>
        )}
        {perms.ticket && app.discordId && (
          <Button variant="secondary" className="w-full" disabled={pending}
            onClick={() => run(() => openApplicantTicket({ applicationId: app.id }), { onSuccess: (r) => { const n = (r as { data?: { number?: number } }).data?.number; if (n) router.push(`/tickets/${n}`); } })}>
            <LifeBuoy /> Ticket mit Bewerber öffnen
          </Button>
        )}
        {perms.decide && final && (
          <Button variant="secondary" className="w-full" disabled={pending} onClick={() => setStatus("IN_REVIEW")}>Entscheidung zurücknehmen</Button>
        )}
        {perms.edit && (
          <Field label="Bearbeiter">
            <NativeSelect value={app.assigneeId ?? ""} disabled={pending} onChange={(e) => run(() => assignApplicationAction({ applicationId: app.id, assigneeId: e.target.value || undefined }))}>
              <option value="">— nicht zugewiesen —</option>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </NativeSelect>
          </Field>
        )}
        {perms.decide && (
          <div className="grid gap-1 border-t pt-3">
            <Button variant="ghost" size="sm" className="justify-start" disabled={pending} onClick={() => run(() => anonymizeApplicationAction({ applicationId: app.id }))}><EyeOff /> Jetzt anonymisieren</Button>
            <Button variant="ghost" size="sm" className="justify-start text-destructive hover:text-destructive" onClick={() => setDel(true)}><Trash2 /> Löschen</Button>
          </div>
        )}
      </div>

      <FormDialog
        open={!!decision} onOpenChange={(o) => !o && setDecision(null)} pending={pending}
        title={decision === "ACCEPTED" ? "Bewerbung annehmen" : "Bewerbung ablehnen"} submitLabel={decision === "ACCEPTED" ? "Annehmen" : "Ablehnen"} destructive={decision === "REJECTED"}
        description="Der Bewerber wird per Discord-DM informiert (sofern aktiviert). Bei Annahme wird die Discord-Rolle der Position vergeben, falls hinterlegt."
        onSubmit={(fd) => run(() => setApplicationStatusAction({ applicationId: app.id, status: decision!, message: String(fd.get("message") ?? "") || undefined }), { onSuccess: () => setDecision(null) })}
      >
        <FormRow label="Nachricht an den Bewerber (optional)" htmlFor="message"><Textarea id="message" name="message" rows={4} maxLength={1000} /></FormRow>
      </FormDialog>

      <FormDialog
        open={interview} onOpenChange={setInterview} title="Bewerbungsgespräch planen" submitLabel="Eintragen" pending={pending}
        description="Legt einen Termin im Kalender an (Kategorie Bewerbungsgespräch) und setzt den Status auf „Gespräch geplant“."
        onSubmit={(fd) => {
          const local = String(fd.get("startAt") ?? "");
          run(() => scheduleInterview({
            applicationId: app.id, startAt: local ? new Date(local) : new Date(NaN), durationMin: Number(fd.get("durationMin") ?? 30),
            location: String(fd.get("location") ?? "") || undefined, participantIds: fd.getAll("participantIds").map(String),
          }), { onSuccess: () => setInterview(false) });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormRow label="Beginn" htmlFor="startAt"><Input id="startAt" name="startAt" type="datetime-local" required /></FormRow>
          <FormRow label="Dauer" htmlFor="durationMin">
            <NativeSelect id="durationMin" name="durationMin" defaultValue="30">{[15, 30, 45, 60, 90].map((m) => <option key={m} value={m}>{m} Minuten</option>)}</NativeSelect>
          </FormRow>
        </div>
        <FormRow label="Ort / Kanal" htmlFor="location"><Input id="location" name="location" placeholder="z. B. Discord – Gesprächsraum 1" maxLength={120} /></FormRow>
        <FormRow label="Weitere Teilnehmer">
          <div className="grid max-h-40 gap-1 overflow-y-auto rounded-lg border p-2">
            {staff.map((s) => (
              <label key={s.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="participantIds" value={s.id} className="accent-white" /> {s.name}</label>
            ))}
          </div>
        </FormRow>
      </FormDialog>

      <FormDialog
        open={del} onOpenChange={setDel} title="Bewerbung löschen" submitLabel="Löschen" destructive pending={pending}
        description={`Bewerbung ${LABELS.applicationStatus[app.status]} wird mit allen Antworten und Notizen unwiderruflich gelöscht.`}
        onSubmit={(fd) => run(() => deleteApplication({ applicationId: app.id, confirm: String(fd.get("confirm") ?? "") as "LÖSCHEN" }))}
      >
        <FormRow label="Zur Bestätigung LÖSCHEN eingeben" htmlFor="confirm"><Input id="confirm" name="confirm" autoComplete="off" /></FormRow>
      </FormDialog>
    </Panel>
  );
}
