"use client";

import { useActionState } from "react";
import { t, intlLocale } from "@/lib/i18n";
import { Check, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { PUBLIC_STATUS, type PublicStatusKey } from "@/lib/public-application";
import { statusAction, type StatusState } from "./actions";

const STEPS = ["Eingegangen", "In Prüfung", "Gespräch", "Entscheidung"];
const fmt = (iso: string) => new Date(iso).toLocaleDateString(intlLocale(), { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" });

/** Öffentliche Suchleiste: Bewerbungsstand per Bewerbungsnummer + Discord-Name. */
export function StatusLookup({ initialNumber = "" }: { initialNumber?: string }) {
  const [state, action, pending] = useActionState<StatusState, FormData>(statusAction, undefined);
  const v = state?.values ?? { number: initialNumber, discord: "" };
  const r = state?.result;
  const s = r ? PUBLIC_STATUS[r.status as PublicStatusKey] : null;

  return (
    <div className="nx-card p-5 sm:p-6">
      <h2 className="flex items-center gap-2 font-medium"><Search className="size-4" /> {t("Bewerbungsstand prüfen")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{t("Gib deine Bewerbungsnummer und deine Discord-ID (oder deinen Discord-Benutzernamen) ein.")}</p>
      <form action={action} className="mt-4 flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="st-number">{t("Bewerbungsnummer")}</label>
        <Input id="st-number" name="number" defaultValue={v.number} required maxLength={20} autoComplete="off" spellCheck={false} placeholder={t("Nummer, z. B. B-0001")} className="h-10 sm:w-56" key={`n${state?.result?.number ?? ""}${v.number}`} />
        <label className="sr-only" htmlFor="st-discord">{t("Discord-ID oder Discord-Name")}</label>
        <Input id="st-discord" name="discord" defaultValue={v.discord} required maxLength={40} autoComplete="off" spellCheck={false} placeholder={t("Discord-ID oder Discord-Name")} className="h-10 flex-1" key={`d${v.discord}`} />
        <Button type="submit" disabled={pending} className="h-10 rounded-full px-5">
          {pending ? <Loader2 className="animate-spin" /> : <Search />} {t("Suchen")}
        </Button>
      </form>

      {state?.error && <p role="alert" className="mt-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{state.error}</p>}

      {r && s && (
        <div className="mt-5 rounded-xl border p-4 sm:p-5" aria-live="polite">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <div className="text-xs text-muted-foreground">{t("Bewerbung")} {r.number} · {r.position}</div>
              <div className={cn("mt-1 text-xl font-semibold", s.tone === "success" && "text-success", s.tone === "danger" && "text-destructive", s.tone === "warning" && "text-warning")}>{s.label}</div>
            </div>
            <div className="text-right text-xs text-muted-foreground">{t("eingegangen")} {fmt(r.submittedAt)}<br />{t("zuletzt aktualisiert")} {fmt(r.updatedAt)}</div>
          </div>
          <ol className="mt-5 grid grid-cols-4 gap-2">
            {STEPS.map((label, i) => {
              const done = i < s.step || (i === s.step && i === 3);
              const current = i === s.step && i !== 3;
              return (
                <li key={t(label)} className="flex flex-col gap-2">
                  <span className={cn("h-1 rounded-full bg-white/10", (done || current) && "bg-white", current && "animate-pulse",
                    i === 3 && done && s.tone === "success" && "bg-success", i === 3 && done && s.tone === "danger" && "bg-destructive")} />
                  <span className={cn("flex items-center gap-1 text-[11px]", done || current ? "text-foreground" : "text-muted-foreground")}>
                    {done && <Check className="size-3" />} {i === 3 && done ? s.label : label}
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="mt-4 text-sm text-muted-foreground">{s.text}</p>
        </div>
      )}
    </div>
  );
}
