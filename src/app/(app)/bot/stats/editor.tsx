"use client";

import { Input } from "@/components/ui/input";
import { FormRow } from "@/components/common/form";
import { Panel } from "@/components/common/page";
import { STAT_PLACEHOLDERS, fillTemplate, type ModuleConfig } from "@/lib/bot/modules";
import { ChannelSelect, ListSection, NumberField, SaveBar, newId, useModuleConfig, type Channel } from "../ui";

type Cfg = ModuleConfig<"statsChannels">;
const LABEL: Record<string, string> = { members: "Mitglieder", humans: "Menschen", bots: "Bots", boosts: "Boosts", channels: "Kanäle", roles: "Rollen", openTickets: "Offene Tickets", team: "Teammitglieder" };

export function StatsEditor({ initial, channels, sample }: { initial: Cfg; channels: Channel[]; sample: Record<string, number> }) {
  const { cfg, set, save, pending, dirty, publish, publishing, publishHint } = useModuleConfig<Cfg>("statsChannels", initial);
  const up = (i: number, p: Partial<Cfg["channels"][number]>) => set({ channels: cfg.channels.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  return (
    <div className="space-y-5">
      <Panel title="So funktioniert es" description="Der Bot benennt die gewählten Kanäle regelmäßig um, z. B. „👥 Mitglieder: 1.234“. Am besten Sprachkanäle verwenden, die niemand betreten darf.">
        <div className="flex flex-wrap gap-2 text-xs">
          {STAT_PLACEHOLDERS.map((p) => <code key={p} className="rounded bg-muted px-1.5 py-0.5">{`{${p}}`} <span className="text-muted-foreground">{LABEL[p]}</span></code>)}
        </div>
        <div className="mt-4 max-w-xs"><NumberField label="Aktualisieren alle" suffix="Min." hint="Discord erlaubt nur 2 Umbenennungen pro 10 Minuten" value={cfg.intervalMin} min={10} max={1440} onChange={(v) => set({ intervalMin: v })} /></div>
      </Panel>
      <ListSection
        title="Statistik-Kanäle" description={`${cfg.channels.length}/10`} items={cfg.channels} addLabel="Kanal" empty="Noch keine Statistik-Kanäle."
        onAdd={() => cfg.channels.length < 10 && set({ channels: [...cfg.channels, { id: newId(), channelId: "", template: "👥 Mitglieder: {members}" }] })}
        onRemove={(i) => set({ channels: cfg.channels.filter((_, j) => j !== i) })}
        render={(c, i) => (
          <div className="grid gap-3 pr-8 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <FormRow label="Kanal"><ChannelSelect value={c.channelId || null} onChange={(v) => up(i, { channelId: v ?? "" })} channels={channels} kind="any" /></FormRow>
            <FormRow label="Name-Vorlage"><Input value={c.template} onChange={(e) => up(i, { template: e.target.value })} maxLength={90} /></FormRow>
            <div className="pb-2 text-sm text-muted-foreground">→ <span className="text-foreground">{fillTemplate(c.template, Object.fromEntries(Object.entries(sample).map(([k, v]) => [k, v.toLocaleString("de-DE")])))}</span></div>
          </div>
        )}
      />
      <SaveBar onSave={save} pending={pending} dirty={dirty} onPublish={publish} publishing={publishing} hint={publishHint} />
    </div>
  );
}
