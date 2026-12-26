"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
import { CalendarClock, CheckCircle2, Trash2, Wrench, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, Panel, Pill } from "@/components/common/page";
import { useAction } from "@/components/common/use-action";
import { MAINTENANCE_PHASE_LABEL, fmtMaintenanceRange, servicesText, type Maintenance, type MaintenancePhase } from "@/lib/status/maintenance";
import { nowMs } from "@/lib/time";
import { cancelMaintenance, completeMaintenance, createMaintenance, deleteMaintenance } from "./actions";

type Item = Maintenance & { phase: MaintenancePhase };
const TONE: Record<MaintenancePhase, "warning" | "brand" | "success" | "neutral"> = { scheduled: "brand", active: "warning", completed: "success", canceled: "neutral" };

/** Lokale Zeit für <input type="datetime-local"> */
function localInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function MaintenanceAdmin({ services, items }: { services: { key: string; label: string }[]; items: Item[] }) {
  const open = items.filter((i) => i.phase === "scheduled" || i.phase === "active");
  const past = items.filter((i) => i.phase === "completed" || i.phase === "canceled");
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      <NewMaintenance services={services} />
      <div className="space-y-6">
        <Panel title={t("Geplant und laufend")} description={t("Diese Wartungen sind gerade öffentlich sichtbar.")}>
          {open.length ? <div className="space-y-3">{open.map((m) => <MaintenanceRow key={m.id} m={m} />)}</div> : <EmptyState icon={CalendarClock} title={t("Keine Wartung geplant")} description={t("Lege links eine neue Wartung an.")} />}
        </Panel>
        {past.length > 0 && (
          <Panel title={t("Vergangen")} description={t("Abgeschlossene und abgesagte Wartungen.")}>
            <div className="space-y-3">{past.map((m) => <MaintenanceRow key={m.id} m={m} />)}</div>
          </Panel>
        )}
      </div>
    </div>
  );
}

function NewMaintenance({ services }: { services: { key: string; label: string }[] }) {
  const { run, pending } = useAction();
  // Vorschlag: morgen zur vollen Stunde, zwei Stunden lang
  const [initial] = useState(() => {
    const start = new Date(nowMs() + 24 * 3600_000);
    start.setMinutes(0, 0, 0);
    return { from: localInput(start), to: localInput(new Date(start.getTime() + 2 * 3600_000)) };
  });
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [chosen, setChosen] = useState<string[]>([]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    run(() => createMaintenance({ title, message, startsAt: new Date(from).toISOString(), endsAt: new Date(to).toISOString(), services: chosen as never }), {
      onSuccess: () => { setTitle(""); setMessage(""); setChosen([]); },
    });
  };

  return (
    <Panel title={t("Neue Wartung ankündigen")} description={t("Zeiten in deutscher Zeit. Ohne ausgewählte Dienste gilt die Wartung für alle Dienste.")}>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="mt-title">{t("Titel")}</Label>
          <Input id="mt-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="z. B. Datenbank-Update" maxLength={120} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="mt-msg">{t("Beschreibung")}</Label>
          <Textarea id="mt-msg" value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={1500} placeholder={t("Was passiert und was merken die Nutzer davon?")} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="mt-from">{t("Beginn")}</Label>
            <Input id="mt-from" type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mt-to">{t("Ende")}</Label>
            <Input id="mt-to" type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} required />
          </div>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">{t("Betroffene Dienste")}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {services.map((s) => (
              <label key={s.key} className="flex items-center gap-2.5 rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2 text-sm">
                <Checkbox checked={chosen.includes(s.key)} onCheckedChange={(v) => setChosen((c) => (v ? [...c, s.key] : c.filter((x) => x !== s.key)))} />
                {s.label}
              </label>
            ))}
          </div>
        </fieldset>
        <Button type="submit" disabled={pending} className="w-full"><Wrench /> {t("Wartung ankündigen")}</Button>
      </form>
    </Panel>
  );
}

function MaintenanceRow({ m }: { m: Item }) {
  const { run, pending } = useAction();
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium">{m.title}</p>
            <Pill tone={TONE[m.phase]} dot>{MAINTENANCE_PHASE_LABEL[m.phase]}</Pill>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{fmtMaintenanceRange(m)} · {servicesText(m)}</p>
          {m.message && <p className="mt-2 whitespace-pre-line text-sm text-foreground/80">{m.message}</p>}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {m.phase === "active" && <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => completeMaintenance({ id: m.id }))}><CheckCircle2 /> {t("Beenden")}</Button>}
          {m.phase === "scheduled" && <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => cancelMaintenance({ id: m.id }))}><XCircle /> {t("Absagen")}</Button>}
          <Button size="sm" variant="ghost" disabled={pending} aria-label={t("Wartung löschen")} onClick={() => { if (confirm(t("Wartung „{0}“ löschen? Sie verschwindet überall, auch aus Discord.", m.title))) run(() => deleteMaintenance({ id: m.id })); }}><Trash2 /></Button>
        </div>
      </div>
    </div>
  );
}
