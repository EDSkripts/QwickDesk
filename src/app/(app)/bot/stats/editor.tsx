"use client";

import { Input } from "@/components/ui/input";
import { FormRow, NativeSelect } from "@/components/common/form";
import { Panel } from "@/components/common/page";
import { STAT_PLACEHOLDERS, STAT_PRESETS, fillTemplate, type ModuleConfig } from "@/lib/bot/modules";
import { fmtRelative } from "@/lib/format";
import { ChannelSelect, ListSection, NumberField, RoleSelect, SaveBar, newId, useModuleConfig, type Channel, type DRole } from "../ui";

type Cfg = ModuleConfig<"statsChannels">;
const LABEL: Record<string, string> = Object.fromEntries(STAT_PRESETS.map((p) => [p.key, p.label]));
const CUSTOM = "__custom";
const MAX_ROLE_COUNTERS = 8;

export function StatsEditor({ initial, channels, roles, sample, roleCounts, liveAt }: {
  initial: Cfg; channels: Channel[]; roles: DRole[]; sample: Record<string, number>; roleCounts: Record<string, number>; liveAt: string | null;
}) {
  const { cfg, set, save, pending, dirty, publish, publishing, publishHint } = useModuleConfig<Cfg>("statsChannels", initial);
  const up = (i: number, p: Partial<Cfg["channels"][number]>) => set({ channels: cfg.channels.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const upRole = (i: number, p: Partial<Cfg["roleCounters"][number]>) => set({ roleCounters: cfg.roleCounters.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const vars = Object.fromEntries(Object.entries(sample).map(([k, v]) => [k, v.toLocaleString("de-DE")]));
  const roleName = (id: string) => roles.find((r) => r.id === id)?.name ?? "Rolle";
  const usedRoles = new Set(cfg.roleCounters.map((r) => r.roleId).filter(Boolean));
  const freeRole = roles.find((r) => !usedRoles.has(r.id));

  return (
    <div className="space-y-5">
      <Panel title="So funktioniert es" description="Der Bot benennt die gewählten Kanäle regelmäßig um, z. B. „👥 Mitglieder: 1.234“. Am besten Sprachkanäle verwenden, die niemand betreten darf.">
        <div className="flex flex-wrap gap-2 text-xs">
          {STAT_PLACEHOLDERS.map((p) => <code key={p} className="rounded bg-muted px-1.5 py-0.5">{`{${p}}`} <span className="text-muted-foreground">{LABEL[p]}</span></code>)}
        </div>
        <div className="mt-4 max-w-xs"><NumberField label="Aktualisieren alle" suffix="Min." hint="Discord erlaubt nur 2 Umbenennungen pro 10 Minuten" value={cfg.intervalMin} min={10} max={1440} onChange={(v) => set({ intervalMin: v })} /></div>
        <p className="mt-3 text-xs text-muted-foreground">
          {liveAt ? <>Vorschau mit den Werten vom Bot, Stand {fmtRelative(liveAt)}.</> : <>Vorschau mit geschätzten Werten – echte Zahlen erscheinen nach dem ersten Lauf des Bots.</>}
        </p>
      </Panel>

      <ListSection
        title="Statistik-Kanäle" description={`${cfg.channels.length}/10 · Standard-Zähler wählen oder eigene Vorlage schreiben`} items={cfg.channels} addLabel="Kanal" empty="Noch keine Statistik-Kanäle."
        onAdd={() => cfg.channels.length < 10 && set({ channels: [...cfg.channels, { id: newId(), channelId: "", template: STAT_PRESETS[0].template }] })}
        onRemove={(i) => set({ channels: cfg.channels.filter((_, j) => j !== i) })}
        render={(c, i) => {
          const preset = STAT_PRESETS.find((p) => p.template === c.template)?.key ?? CUSTOM;
          return (
            <div className="grid gap-3 pr-8 sm:grid-cols-2">
              <FormRow label="Zähler">
                <NativeSelect value={preset} onChange={(e) => { const p = STAT_PRESETS.find((x) => x.key === e.target.value); if (p) up(i, { template: p.template }); }}>
                  {STAT_PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                  <option value={CUSTOM}>Eigene Vorlage …</option>
                </NativeSelect>
              </FormRow>
              <FormRow label="Kanal"><ChannelSelect value={c.channelId || null} onChange={(v) => up(i, { channelId: v ?? "" })} channels={channels} kind="any" /></FormRow>
              <FormRow label="Name-Vorlage"><Input value={c.template} onChange={(e) => up(i, { template: e.target.value })} maxLength={90} /></FormRow>
              <div className="self-end pb-2 text-sm text-muted-foreground">→ <span className="text-foreground">{fillTemplate(c.template, vars)}</span></div>
            </div>
          );
        }}
      />

      <ListSection
        title="Rollenzähler"
        description={`Zähle Mitglieder mit den ausgewählten Rollen. Es können nur ${MAX_ROLE_COUNTERS} Rollenzähler erstellt werden und nur einer pro Rolle. · ${cfg.roleCounters.length}/${MAX_ROLE_COUNTERS}`}
        items={cfg.roleCounters} addLabel="Rollenzähler" empty="Noch keine Rollenzähler."
        onAdd={() => cfg.roleCounters.length < MAX_ROLE_COUNTERS && set({ roleCounters: [...cfg.roleCounters, { id: newId(), channelId: "", roleId: freeRole?.id ?? "", template: "{role}: {count}" }] })}
        onRemove={(i) => set({ roleCounters: cfg.roleCounters.filter((_, j) => j !== i) })}
        render={(r, i) => {
          const taken = cfg.roleCounters.some((x, j) => j !== i && x.roleId && x.roleId === r.roleId);
          const count = roleCounts[r.roleId];
          return (
            <div className="grid gap-3 pr-8 sm:grid-cols-2">
              <FormRow label="Rolle">
                <RoleSelect value={r.roleId || null} onChange={(v) => upRole(i, { roleId: v ?? "" })} roles={roles.filter((x) => x.id === r.roleId || !usedRoles.has(x.id))} none="— Rolle wählen —" />
              </FormRow>
              <FormRow label="Kanal"><ChannelSelect value={r.channelId || null} onChange={(v) => upRole(i, { channelId: v ?? "" })} channels={channels} kind="any" /></FormRow>
              <FormRow label="Name-Vorlage"><Input value={r.template} onChange={(e) => upRole(i, { template: e.target.value })} maxLength={90} placeholder="{role}: {count}" /></FormRow>
              <div className="self-end pb-2 text-sm text-muted-foreground">
                {taken
                  ? <span className="text-destructive">Für diese Rolle gibt es schon einen Zähler.</span>
                  : <>→ <span className="text-foreground">{fillTemplate(r.template, { ...vars, role: roleName(r.roleId), count: count === undefined ? "…" : count.toLocaleString("de-DE") })}</span></>}
              </div>
            </div>
          );
        }}
      />
      <p className="px-1 text-xs text-muted-foreground"><code className="rounded bg-muted px-1">{"{role}"}</code> Rollenname · <code className="rounded bg-muted px-1">{"{count}"}</code> Anzahl der Mitglieder mit der Rolle</p>
      <SaveBar onSave={save} pending={pending} dirty={dirty} onPublish={publish} publishing={publishing} hint={publishHint} />
    </div>
  );
}
