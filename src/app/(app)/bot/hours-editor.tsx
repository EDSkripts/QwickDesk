"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { WEEKDAYS, isSupportOpen, nextOpening, scheduleLines, type SupportDay } from "@/lib/support-hours";

/** Wochenplan bearbeiten (Mo–So, je ein Zeitfenster) – genutzt für Ticket-Supportzeiten und den Warteraum. */
export function WeekHoursEditor({ days, onChange }: { days: SupportDay[]; onChange: (days: SupportDay[]) => void }) {
  const setDay = (i: number, patch: Partial<SupportDay>) => onChange(days.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  return (
    <>
      <ul className="divide-y rounded-lg border">
        {days.map((d, i) => (
          <li key={WEEKDAYS[i]} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
            <label className="flex w-32 items-center gap-2"><Switch checked={d.open} onCheckedChange={(v) => setDay(i, { open: v })} aria-label={`${WEEKDAYS[i]} geöffnet`} /> {WEEKDAYS[i]}</label>
            {d.open ? (
              <span className="flex items-center gap-2">
                <Input type="time" value={d.from} onChange={(e) => setDay(i, { from: e.target.value })} className="w-28" aria-label={`${WEEKDAYS[i]} von`} />
                <span className="text-muted-foreground">bis</span>
                <Input type="time" value={d.to === "24:00" ? "23:59" : d.to} onChange={(e) => setDay(i, { to: e.target.value })} className="w-28" aria-label={`${WEEKDAYS[i]} bis`} />
                {d.to <= d.from && <span className="text-xs text-muted-foreground">bis in den Folgetag</span>}
              </span>
            ) : <span className="text-muted-foreground">geschlossen</span>}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="secondary" onClick={() => onChange(days.map((d, i) => (i < 5 ? { ...days[0] } : d)))}>Montag auf Mo–Fr übernehmen</Button>
        <Button type="button" size="sm" variant="secondary" onClick={() => onChange(days.map(() => ({ ...days[0] })))}>Montag auf alle Tage übernehmen</Button>
      </div>
    </>
  );
}

/** Kurzer Status „Jetzt geöffnet / geschlossen · wieder …“ plus Wochenübersicht. */
export function HoursStatus({ days }: { days: SupportDay[] }) {
  const open = isSupportOpen(days);
  const next = open ? null : nextOpening(days);
  return (
    <div className="rounded-lg border bg-muted/20 px-3 py-2 text-sm">
      <div>{open ? "🟢 " : "🔴 "}<b>{open ? "Jetzt geöffnet" : "Jetzt geschlossen"}</b>{next ? <span className="text-muted-foreground"> · wieder {next}</span> : null}</div>
      <div className="mt-1 text-xs text-muted-foreground">{scheduleLines(days).join(" · ")}</div>
    </div>
  );
}
