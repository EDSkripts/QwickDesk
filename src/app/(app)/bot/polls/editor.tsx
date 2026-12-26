"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
import { Plus, Square, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmButton, FormRow } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { EmptyState, Panel, Pill } from "@/components/common/page";
import { fmtRelative } from "@/lib/format";
import type { ModuleConfig } from "@/lib/bot/modules";
import { ChannelSelect, NumberField, RoleMulti, SaveBar, ToggleRow, useModuleConfig, type Channel, type DRole } from "../ui";
import { closePoll, createPoll, deletePoll } from "./actions";

type Poll = {
  id: string; question: string; options: string[]; channelId: string; published: boolean; multiple: boolean; endsAt: string | null; closedAt: string | null;
  createdByTag: string; createdAt: string; counts: number[]; voters: number; ended: boolean;
};

export function PollsEditor({ initial, polls, channels, roles }: { initial: ModuleConfig<"polls">; polls: Poll[]; channels: Channel[]; roles: DRole[] }) {
  const { cfg, set, save, pending: savePending, dirty, publish, publishing, publishHint } = useModuleConfig<ModuleConfig<"polls">>("polls", initial);
  const { run, pending } = useAction();
  const [form, setForm] = useState({ question: "", options: ["", ""], channelId: initial.defaultChannelId, multiple: false, durationH: 24 });

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
      <div className="space-y-5">
        <Panel title={t("Umfragen")} description={t("Abstimmung per Button in Discord – Ergebnisse aktualisieren sich live.")}>
          {polls.length === 0 ? <EmptyState title={t("Noch keine Umfragen")} description={t("Erstelle rechts deine erste Umfrage oder nutze /umfrage in Discord.")} /> : (
            <ul className="space-y-4">
              {polls.map((p) => {
                const total = p.counts.reduce((a, b) => a + b, 0);
                const ended = p.ended;
                return (
                  <li key={p.id} className="rounded-xl border p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="font-medium">{p.question}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <Pill tone={ended ? "neutral" : p.published ? "success" : "warning"}>{ended ? "beendet" : p.published ? t("läuft") : t("wartet auf Bot")}</Pill>
                          {p.multiple && <Pill>{t("Mehrfachauswahl")}</Pill>}
                          {p.voters} {t("Teilnehmende · von")} {p.createdByTag} · {fmtRelative(new Date(p.createdAt))}
                          {!ended && p.endsAt && <> {t("· endet")} {fmtRelative(new Date(p.endsAt))}</>}
                        </div>
                      </div>
                      <div className="flex gap-1">
                        {!ended && <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => closePoll({ id: p.id }))}><Square /> {t("Beenden")}</Button>}
                        <ConfirmButton title={t("Umfrage löschen?")} description={t("Auch die Nachricht in Discord wird gelöscht.")} variant="ghost" size="icon-sm" pending={pending} onConfirm={() => run(() => deletePoll({ id: p.id }))}><Trash2 /></ConfirmButton>
                      </div>
                    </div>
                    <div className="mt-3 space-y-2">
                      {p.options.map((o, i) => {
                        const pct = total ? Math.round((p.counts[i] / total) * 100) : 0;
                        return (
                          <div key={i}>
                            <div className="flex justify-between text-sm"><span>{o}</span><span className="tabular-nums text-muted-foreground">{p.counts[i]} · {pct} %</span></div>
                            <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} /></div>
                          </div>
                        );
                      })}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
        <Panel title={t("Einstellungen")}>
          <div className="grid gap-4 lg:grid-cols-2">
            <FormRow label={t("Standardkanal")}><ChannelSelect value={cfg.defaultChannelId} onChange={(v) => set({ defaultChannelId: v })} channels={channels} /></FormRow>
            <FormRow label={t("Wer darf /umfrage in Discord nutzen?")} hint={t("Zusätzlich alle mit dem Recht Bot-Einstellungen")}><RoleMulti value={cfg.managerRoleIds} onChange={(v) => set({ managerRoleIds: v })} roles={roles} /></FormRow>
          </div>
          <div className="mt-4"><SaveBar onSave={save} pending={savePending} dirty={dirty} onPublish={publish} publishing={publishing} hint={publishHint} /></div>
        </Panel>
      </div>

      <div className="xl:sticky xl:top-20 xl:self-start">
        <Panel title={t("Neue Umfrage")}>
          <div className="space-y-4">
            <FormRow label={t("Frage")}><Input value={form.question} onChange={(e) => setForm({ ...form, question: e.target.value })} maxLength={250} placeholder={t("Welches Mod-Projekt als Nächstes?")} /></FormRow>
            <div className="space-y-2">
              <div className="text-sm font-medium">{t("Antworten")}</div>
              {form.options.map((o, i) => (
                <div key={i} className="flex gap-2">
                  <Input value={o} onChange={(e) => setForm({ ...form, options: form.options.map((x, j) => (j === i ? e.target.value : x)) })} maxLength={80} placeholder={t("Antwort {0}", i + 1)} />
                  {form.options.length > 2 && <Button size="icon" variant="ghost" aria-label={t("Entfernen")} onClick={() => setForm({ ...form, options: form.options.filter((_, j) => j !== i) })}><X /></Button>}
                </div>
              ))}
              {form.options.length < 10 && <Button size="sm" variant="ghost" onClick={() => setForm({ ...form, options: [...form.options, ""] })}><Plus /> {t("Antwort")}</Button>}
            </div>
            <FormRow label={t("Kanal")}><ChannelSelect value={form.channelId} onChange={(v) => setForm({ ...form, channelId: v })} channels={channels} /></FormRow>
            <NumberField label={t("Laufzeit")} value={form.durationH} onChange={(v) => setForm({ ...form, durationH: v })} min={0} max={720} suffix={t("Std.")} hint={t("0 = bis manuell beendet")} />
            <ToggleRow label={t("Mehrfachauswahl erlauben")} checked={form.multiple} onChange={(v) => setForm({ ...form, multiple: v })} />
            <Button className="w-full" disabled={pending || !form.channelId} onClick={() => run(
              () => createPoll({ ...form, channelId: form.channelId ?? "", options: form.options.map((o) => o.trim()).filter(Boolean) }),
              { onSuccess: () => setForm({ ...form, question: "", options: ["", ""] }) },
            )}>{t("Umfrage posten")}</Button>
          </div>
        </Panel>
      </div>
    </div>
  );
}
