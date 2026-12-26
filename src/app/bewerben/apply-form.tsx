"use client";

import Link from "next/link";
import { t } from "@/lib/i18n";
import { useState, type FormEvent } from "react";
import { CheckCircle2, Loader2, Paperclip, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { APPLY_FILES, checkApplyFiles } from "@/lib/public-application";

type Q = { id: string; label: string; placeholder: string | null; type: string; required: boolean; options: string[]; minLength: number | null; maxLength: number | null };

export function ApplyForm({ positionId, questions, retentionDays, hasRequirements = false }: { positionId: string; questions: Q[]; retentionDays: number; hasRequirements?: boolean }) {
  // Abgeschickt wird über dieselbe Schnittstelle wie die eigenständige Bewerbungsseite (mit Anhängen).
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ number: string; position: string } | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const state = done ? { done } : null;
  const v: Record<string, string> = {};

  function addFiles(list: FileList | null) {
    if (!list?.length) return;
    const next = [...files, ...Array.from(list)].slice(0, APPLY_FILES.maxCount + 1);
    const err = checkApplyFiles(next);
    setError(err);
    if (!err) setFiles(next);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.delete("files");
    for (const f of files) fd.append("files", f, f.name);
    const err = checkApplyFiles(files);
    if (err) return setError(err);
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/public/apply", { method: "POST", body: fd });
      const r = await res.json().catch(() => null);
      if (r?.ok) { setDone({ number: r.number, position: r.position }); window.scrollTo({ top: 0, behavior: "smooth" }); }
      else setError(r?.error ?? (res.status === 413 ? t("Deine Anhänge sind zusammen zu groß (max. {0} MB).", APPLY_FILES.maxTotalMb) : t("Die Bewerbung konnte nicht gesendet werden. Bitte versuche es noch einmal.")));
    } catch {
      setError(t("Die Bewerbung konnte nicht gesendet werden. Bitte prüfe deine Verbindung und versuche es noch einmal."));
    } finally {
      setPending(false);
    }
  }

  if (state?.done) {
    return (
      <div className="flex flex-col items-center py-6 text-center">
        <CheckCircle2 className="size-12 text-success" />
        <h2 className="mt-4 text-xl font-semibold">{t("Danke für deine Bewerbung!")}</h2>
        {state.done.number !== "—" && (
          <p className="mt-2 text-sm text-muted-foreground">
            {t("Deine Bewerbung")} <span className="font-medium text-foreground">{state.done.number}</span>
            {state.done.position && <> {t("als")} <span className="font-medium text-foreground">{state.done.position}</span></>} {t("ist eingegangen.")}
          </p>
        )}
        <p className="mt-2 max-w-sm text-sm text-muted-foreground">{t("Das Team schaut sie sich an und meldet sich über Discord bei dir.")}</p>
        {state.done.number !== "—" && <p className="mt-2 max-w-sm text-sm text-muted-foreground">{t("Notiere dir deine Nummer – zusammen mit deiner Discord-ID kannst du den Stand deiner Bewerbung jederzeit hier auf der Seite abfragen.")}</p>}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {state.done.number !== "—" && <Button asChild className="rounded-full"><Link href={`/bewerben?nr=${encodeURIComponent(state.done.number)}#status`}>{t("Bewerbungsstand ansehen")}</Link></Button>}
          <Button asChild variant="outline" className="rounded-full"><Link href="/">{t("Zur Startseite")}</Link></Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <input type="hidden" name="positionId" value={positionId} />
      {/* Honeypot – für Menschen unsichtbar */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>

      <Field id="discordId" label={t("Deine Discord-ID")} required hint={t("Du musst Mitglied auf unserem Discord-Server sein – darüber meldet sich das Team und kann ein Ticket mit dir öffnen.")}>
        <Input id="discordId" name="discordId" defaultValue={v.discordId} required maxLength={40} inputMode="numeric" autoComplete="off" spellCheck={false} placeholder="z. B. 123456789012345678" className="h-10 font-mono sm:max-w-xs" />
        <details className="rounded-lg border px-3 py-2 text-xs text-muted-foreground">
          <summary className="cursor-pointer select-none text-foreground/80">{t("So findest du deine Discord-ID")}</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-4">
            <li>{t("Discord öffnen →")} <b>{t("Einstellungen")}</b> {t("(Zahnrad) →")} <b>{t("Erweitert")}</b> → <b>{t("Entwicklermodus")}</b> {t("einschalten.")}</li>
            <li>{t("Auf dein eigenes Profilbild bzw. deinen Namen klicken (unten links oder in der Mitgliederliste).")}</li>
            <li><b>{t("„Benutzer-ID kopieren“")}</b> {t("wählen und hier einfügen. Die ID besteht nur aus Ziffern.")}</li>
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
              <option value="" disabled>{t("Bitte wählen …")}</option>
              {q.options.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          ) : (
            <Input id={`q_${q.id}`} name={`q_${q.id}`} defaultValue={v[`q_${q.id}`]} required={q.required} inputMode={q.type === "NUMBER" ? "decimal" : undefined}
              minLength={q.minLength ?? undefined} maxLength={q.maxLength ?? 4000} placeholder={q.placeholder ?? undefined} className="h-10" />
          )}
        </Field>
      ))}

      <Field id="files" label={t("Anhänge (optional)")} hint={t("Lebenslauf, Arbeitsproben, Video … bis zu {0} Dateien, zusammen max. {1} MB. Erlaubt: {2}.", APPLY_FILES.maxCount, APPLY_FILES.maxTotalMb, APPLY_FILES.label)}>
        <label htmlFor="files" className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-input px-3 py-4 text-sm text-muted-foreground transition-colors hover:border-white/25 hover:text-foreground has-[:disabled]:pointer-events-none has-[:disabled]:opacity-50">
          <Paperclip className="size-4" /> {t("Dateien auswählen")}
          <input id="files" type="file" multiple accept={APPLY_FILES.accept} className="sr-only" disabled={files.length >= APPLY_FILES.maxCount}
            onChange={(e) => { addFiles(e.currentTarget.files); e.currentTarget.value = ""; }} />
        </label>
        {files.length > 0 && (
          <ul className="space-y-1.5">
            {files.map((f, i) => (
              <li key={`${f.name}-${i}`} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
                <span className="min-w-0 truncate">{f.name}</span>
                <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                  {f.size < 1048576 ? `${Math.max(1, Math.round(f.size / 1024))} KB` : `${(f.size / 1048576).toFixed(1).replace(".", ",")} MB`}
                  <button type="button" aria-label={`${f.name} entfernen`} className="rounded p-0.5 hover:bg-white/10 hover:text-foreground" onClick={() => setFiles(files.filter((_, j) => j !== i))}><X className="size-3.5" /></button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Field>

      {hasRequirements && (
        <label className="flex cursor-pointer items-start gap-2.5 text-sm text-muted-foreground">
          <Checkbox name="requirements" defaultChecked={v.requirements === "on"} required className="mt-0.5" />
          <span>{t("Ich erfülle die oben genannten Bewerbungskriterien.")}</span>
        </label>
      )}
      <label className="flex cursor-pointer items-start gap-2.5 text-sm text-muted-foreground">
        <Checkbox name="consent" defaultChecked={v.consent === "on"} required className="mt-0.5" />
        <span>{t("Ich bin einverstanden, dass das Team meine Angaben zur Bearbeitung der Bewerbung speichert. Sie werden nach spätestens")} {retentionDays} {t("Tagen gelöscht.")}</span>
      </label>

      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

      <Button type="submit" className="h-10 w-full rounded-full sm:w-auto sm:px-8" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} {pending && files.length ? t("Wird hochgeladen …") : t("Bewerbung absenden")}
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
