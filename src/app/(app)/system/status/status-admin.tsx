"use client";

import { useState } from "react";
import { t, intlLocale } from "@/lib/i18n";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormRow } from "@/components/common/form";
import { Panel } from "@/components/common/page";
import { useAction } from "@/components/common/use-action";
import { cn } from "@/lib/utils";
import { IMPACT_LABEL, PHASE_LABEL, type Impact, type Phase } from "@/lib/status/services";
import { addIncidentUpdate, createIncident, deleteIncident } from "./actions";

type Incident = {
  id: string; title: string; impact: string; phase: string; auto: boolean; services: string[];
  startedAt: string; resolvedAt: string | null; updates: { id: string; phase: string; message: string; createdAt: string }[];
};
type Svc = { key: string; label: string };

const selectCls = "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40";
const fmt = (d: string) => new Intl.DateTimeFormat(intlLocale(), { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(d));

export function StatusAdmin({ incidents, services }: { incidents: Incident[]; services: Svc[] }) {
  const [creating, setCreating] = useState(false);
  const open = incidents.filter((i) => !i.resolvedAt);
  const done = incidents.filter((i) => i.resolvedAt);
  const label = (k: string) => services.find((s) => s.key === k)?.label ?? k;

  return (
    <div className="space-y-6">
      <Panel
        title={t("Aktuelle Störungen und Wartungen")}
        description={open.length ? t("{0} offen", open.length) : t("Zurzeit ist nichts gemeldet.")}
        actions={!creating && <Button size="sm" className="rounded-full" onClick={() => setCreating(true)}><Plus /> {t("Neu melden")}</Button>}
      >
        <div className="space-y-4">
          {creating && <CreateForm services={services} onDone={() => setCreating(false)} />}
          {open.map((i) => <IncidentItem key={i.id} incident={i} label={label} />)}
          {!open.length && !creating && <p className="text-sm text-muted-foreground">{t("Alle Dienste laufen ohne gemeldete Störung.")}</p>}
        </div>
      </Panel>

      {done.length > 0 && (
        <Panel title={t("Behoben (letzte 30 Tage)")}>
          <div className="space-y-3">{done.map((i) => <IncidentItem key={i.id} incident={i} label={label} />)}</div>
        </Panel>
      )}
    </div>
  );
}

function CreateForm({ services, onDone }: { services: Svc[]; onDone: () => void }) {
  const { run, pending } = useAction();
  const [picked, setPicked] = useState<string[]>([]);
  const [impact, setImpact] = useState<Impact>("MINOR");
  return (
    <form
      className="space-y-4 rounded-2xl border border-white/10 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        void run(() => createIncident({
          title: String(fd.get("title") ?? ""), impact, phase: String(fd.get("phase")) as Phase, services: picked, message: String(fd.get("message") ?? ""),
        }), { onSuccess: onDone });
      }}
    >
      <FormRow label={t("Titel")}><Input name="title" maxLength={160} placeholder={impact === "MAINTENANCE" ? t("z. B. Geplante Wartung der Datenbank") : t("z. B. Bot reagiert verzögert")} required /></FormRow>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormRow label={t("Art")}>
          <select className={selectCls} value={impact} onChange={(e) => setImpact(e.target.value as Impact)}>
            {(Object.keys(IMPACT_LABEL) as Impact[]).map((k) => <option key={k} value={k}>{IMPACT_LABEL[k]}</option>)}
          </select>
        </FormRow>
        <FormRow label={t("Stand")}>
          <select name="phase" className={selectCls} defaultValue="INVESTIGATING">
            {(Object.keys(PHASE_LABEL) as Phase[]).map((k) => <option key={k} value={k}>{PHASE_LABEL[k]}</option>)}
          </select>
        </FormRow>
      </div>
      <FormRow label={t("Betroffene Dienste")}>
        <div className="flex flex-wrap gap-2">
          {services.map((s) => {
            const on = picked.includes(s.key);
            return (
              <button key={s.key} type="button" onClick={() => setPicked(on ? picked.filter((k) => k !== s.key) : [...picked, s.key])}
                className={cn("rounded-full border px-3 py-1 text-xs transition-colors", on ? "border-[#5b9cff]/60 bg-[#5b9cff]/15 text-foreground" : "border-white/10 text-muted-foreground hover:border-white/25")}>
                {s.label}
              </button>
            );
          })}
        </div>
      </FormRow>
      <FormRow label={t("Nachricht an die Nutzer")} hint={t("Erscheint öffentlich auf der Statusseite.")}>
        <Textarea name="message" rows={3} maxLength={4000} placeholder={t("Was ist los, und was tun wir dagegen?")} required />
      </FormRow>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>{t("Abbrechen")}</Button>
        <Button type="submit" disabled={pending}>{t("Veröffentlichen")}</Button>
      </div>
    </form>
  );
}

function IncidentItem({ incident: i, label }: { incident: Incident; label: (k: string) => string }) {
  const { run, pending } = useAction();
  const [phase, setPhase] = useState<Phase>(i.resolvedAt ? "RESOLVED" : "MONITORING");
  const [msg, setMsg] = useState("");
  return (
    <div className="rounded-2xl border border-white/10 p-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full border border-white/15 px-2.5 py-0.5">{IMPACT_LABEL[i.impact as Impact]}</span>
        <span className="rounded-full border border-white/15 px-2.5 py-0.5">{PHASE_LABEL[i.phase as Phase]}</span>
        {i.auto && <span className="rounded-full border border-[#5b9cff]/30 px-2.5 py-0.5 text-[#8db8ff]">{t("automatisch erkannt")}</span>}
        <span className="text-muted-foreground">{i.services.map(label).join(", ")}</span>
        <span className="ml-auto text-muted-foreground">{fmt(i.startedAt)}{i.resolvedAt ? ` – ${fmt(i.resolvedAt)}` : ""}</span>
      </div>
      <p className="mt-2 font-medium">{i.title}</p>
      <ol className="mt-3 space-y-2 border-l border-white/10 pl-3 text-sm">
        {i.updates.map((u) => (
          <li key={u.id}><span className="font-medium">{PHASE_LABEL[u.phase as Phase]}</span> <span className="text-muted-foreground">· {fmt(u.createdAt)}</span><p className="text-muted-foreground">{u.message}</p></li>
        ))}
      </ol>
      <form
        className="mt-4 flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => addIncidentUpdate({ id: i.id, phase, message: msg }), { onSuccess: () => setMsg("") });
        }}
      >
        <select className={cn(selectCls, "sm:w-48")} value={phase} onChange={(e) => setPhase(e.target.value as Phase)}>
          {(Object.keys(PHASE_LABEL) as Phase[]).map((k) => <option key={k} value={k}>{PHASE_LABEL[k]}</option>)}
        </select>
        <Input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={t("Neues Update für die Statusseite …")} maxLength={4000} />
        <Button type="submit" disabled={pending || msg.trim().length < 3}>{t("Posten")}</Button>
        <Button type="button" variant="ghost" size="icon" aria-label={t("Löschen")} disabled={pending}
          onClick={() => { if (confirm(t("„{0}“ endgültig löschen?", i.title))) void run(() => deleteIncident({ id: i.id })); }}>
          <Trash2 />
        </Button>
      </form>
    </div>
  );
}
