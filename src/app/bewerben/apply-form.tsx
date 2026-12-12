"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { applyAction, type ApplyState } from "./actions";

type Q = { id: string; label: string; placeholder: string | null; type: string; required: boolean; options: string[]; minLength: number | null; maxLength: number | null };

export function ApplyForm({ positionId, questions, retentionDays, hasRequirements = false }: { positionId: string; questions: Q[]; retentionDays: number; hasRequirements?: boolean }) {
  const [state, action, pending] = useActionState<ApplyState, FormData>(applyAction, undefined);
  const v = state?.values ?? {};

  if (state?.done) {
    return (
      <div className="flex flex-col items-center py-6 text-center">
        <CheckCircle2 className="size-12 text-success" />
        <h2 className="mt-4 text-xl font-semibold">Danke für deine Bewerbung!</h2>
        {state.done.number !== "—" && (
          <p className="mt-2 text-sm text-muted-foreground">
            Deine Bewerbung <span className="font-medium text-foreground">{state.done.number}</span>
            {state.done.position && <> als <span className="font-medium text-foreground">{state.done.position}</span></>} ist eingegangen.
          </p>
        )}
        <p className="mt-2 max-w-sm text-sm text-muted-foreground">Das Team schaut sie sich an und meldet sich über Discord bei dir.</p>
        {state.done.number !== "—" && <p className="mt-2 max-w-sm text-sm text-muted-foreground">Notiere dir deine Nummer – zusammen mit deiner Discord-ID kannst du den Stand deiner Bewerbung jederzeit hier auf der Seite abfragen.</p>}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {state.done.number !== "—" && <Button asChild className="rounded-full"><Link href={`/bewerben?nr=${encodeURIComponent(state.done.number)}#status`}>Bewerbungsstand ansehen</Link></Button>}
          <Button asChild variant="outline" className="rounded-full"><Link href="/">Zur Startseite</Link></Button>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="positionId" value={positionId} />
      {/* Honeypot – für Menschen unsichtbar */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>

      <Field id="discordId" label="Deine Discord-ID" required hint="Du musst Mitglied auf unserem Discord-Server sein – darüber meldet sich das Team und kann ein Ticket mit dir öffnen.">
        <Input id="discordId" name="discordId" defaultValue={v.discordId} required maxLength={40} inputMode="numeric" autoComplete="off" spellCheck={false} placeholder="z. B. 123456789012345678" className="h-10 font-mono sm:max-w-xs" />
        <details className="rounded-lg border px-3 py-2 text-xs text-muted-foreground">
          <summary className="cursor-pointer select-none text-foreground/80">So findest du deine Discord-ID</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-4">
            <li>Discord öffnen → <b>Einstellungen</b> (Zahnrad) → <b>Erweitert</b> → <b>Entwicklermodus</b> einschalten.</li>
            <li>Auf dein eigenes Profilbild bzw. deinen Namen klicken (unten links oder in der Mitgliederliste).</li>
            <li><b>„Benutzer-ID kopieren“</b> wählen und hier einfügen. Die ID besteht nur aus Ziffern.</li>
          </ol>
        </details>
      </Field>

      {questions.map((q) => (
        <Field key={q.id} id={`q_${q.id}`} label={q.label} required={q.required}
          hint={q.minLength ? `mindestens ${q.minLength} Zeichen` : undefined}>
          {q.type === "LONG_TEXT" ? (
            <Textarea id={`q_${q.id}`} name={`q_${q.id}`} defaultValue={v[`q_${q.id}`]} required={q.required} minLength={q.minLength ?? undefined} maxLength={q.maxLength ?? 4000} placeholder={q.placeholder ?? undefined} className="min-h-28" />
          ) : q.type === "SELECT" && q.options.length ? (
            <select id={`q_${q.id}`} name={`q_${q.id}`} required={q.required} defaultValue={v[`q_${q.id}`] ?? ""}
              className="h-10 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30">
              <option value="" disabled>Bitte wählen …</option>
              {q.options.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          ) : (
            <Input id={`q_${q.id}`} name={`q_${q.id}`} defaultValue={v[`q_${q.id}`]} required={q.required} inputMode={q.type === "NUMBER" ? "decimal" : undefined}
              minLength={q.minLength ?? undefined} maxLength={q.maxLength ?? 4000} placeholder={q.placeholder ?? undefined} className="h-10" />
          )}
        </Field>
      ))}

      {hasRequirements && (
        <label className="flex cursor-pointer items-start gap-2.5 text-sm text-muted-foreground">
          <Checkbox key={`r${state?.attempt ?? 0}`} name="requirements" defaultChecked={v.requirements === "on"} required className="mt-0.5" />
          <span>Ich erfülle die oben genannten Bewerbungskriterien.</span>
        </label>
      )}
      <label className="flex cursor-pointer items-start gap-2.5 text-sm text-muted-foreground">
        <Checkbox key={state?.attempt ?? 0} name="consent" defaultChecked={v.consent === "on"} required className="mt-0.5" />
        <span>Ich bin einverstanden, dass das Team meine Angaben zur Bearbeitung der Bewerbung speichert. Sie werden nach spätestens {retentionDays} Tagen gelöscht.</span>
      </label>

      {state?.error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{state.error}</p>}

      <Button type="submit" className="h-10 w-full rounded-full sm:w-auto sm:px-8" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Bewerbung absenden
      </Button>
    </form>
  );
}

function Field({ id, label, required, hint, children }: { id: string; label: string; required?: boolean; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}{required && <span className="text-destructive"> *</span>}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
