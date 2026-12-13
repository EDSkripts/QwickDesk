"use client";

import { Unlock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormRow, NativeSelect } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { liftLockdown } from "../actions";
import { Panel } from "@/components/common/page";
import type { ModuleConfig } from "@/lib/bot/modules";
import { ChannelMulti, ChannelSelect, NumberField, RoleMulti, RoleSelect, SaveBar, ToggleRow, useModuleConfig, type Channel, type DRole } from "../ui";

type Cfg = ModuleConfig<"antiRaid">;

export function AntiRaidEditor({ initial, channels, roles }: { initial: Cfg; channels: Channel[]; roles: DRole[] }) {
  const { cfg, set, save, pending, dirty, publish, publishing, publishHint } = useModuleConfig<Cfg>("antiRaid", initial);
  const { raid, accountAge: age, spam, mentions } = cfg;
  const { run, pending: unlocking } = useAction();
  return (
    <div className="space-y-5">
      <Panel title="Alarm">
        <div className="grid gap-4 lg:grid-cols-2">
          <FormRow label="Alarm-Kanal"><ChannelSelect value={cfg.alertChannelId} onChange={(v) => set({ alertChannelId: v })} channels={channels} /></FormRow>
          <FormRow label="Rolle anpingen"><RoleSelect value={cfg.alertRoleId} onChange={(v) => set({ alertRoleId: v })} roles={roles} /></FormRow>
          <FormRow label="Ausgenommene Rollen" className="lg:col-span-2"><RoleMulti value={cfg.exemptRoleIds} onChange={(v) => set({ exemptRoleIds: v })} roles={roles} /></FormRow>
        </div>
      </Panel>

      <Panel title="Raid-Erkennung" description="Viele Beitritte in kurzer Zeit lösen den Schutz aus." actions={<Button size="sm" variant="secondary" disabled={unlocking} onClick={() => run(() => liftLockdown({}))}><Unlock /> Lockdown sofort aufheben</Button>}>
        <div className="space-y-4">
          <ToggleRow label="Raid-Erkennung aktiv" checked={raid.enabled} onChange={(v) => set({ raid: { ...raid, enabled: v } })} />
          <div className="grid gap-4 sm:grid-cols-3">
            <NumberField label="Beitritte" value={raid.joins} min={3} max={100} onChange={(v) => set({ raid: { ...raid, joins: v } })} />
            <NumberField label="innerhalb von" suffix="Sek." value={raid.windowSec} min={5} max={300} onChange={(v) => set({ raid: { ...raid, windowSec: v } })} />
            <FormRow label="Reaktion">
              <NativeSelect value={raid.action} onChange={(e) => set({ raid: { ...raid, action: e.target.value as Cfg["raid"]["action"] } })}>
                <option value="ALERT">Nur alarmieren</option>
                <option value="KICK">Neue Mitglieder kicken</option>
                <option value="LOCKDOWN">Lockdown (Kanäle sperren + kicken)</option>
              </NativeSelect>
            </FormRow>
          </div>
          {raid.action === "LOCKDOWN" && (
            <div className="grid gap-4 lg:grid-cols-[auto_1fr]">
              <NumberField label="Lockdown-Dauer" suffix="Min." value={raid.lockdownMinutes} min={1} max={1440} onChange={(v) => set({ raid: { ...raid, lockdownMinutes: v } })} />
              <FormRow label="Zu sperrende Kanäle" hint="Leer = alle Textkanäle, in denen @everyone schreiben darf"><ChannelMulti value={raid.lockdownChannelIds} onChange={(v) => set({ raid: { ...raid, lockdownChannelIds: v } })} channels={channels} /></FormRow>
            </div>
          )}
        </div>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-3">
        <Panel title="Kontoalter">
          <div className="space-y-4">
            <ToggleRow label="Neue Konten prüfen" checked={age.enabled} onChange={(v) => set({ accountAge: { ...age, enabled: v } })} />
            <NumberField label="Mindestalter" suffix="Tage" value={age.minDays} min={1} max={365} onChange={(v) => set({ accountAge: { ...age, minDays: v } })} />
            <FormRow label="Reaktion">
              <NativeSelect value={age.action} onChange={(e) => set({ accountAge: { ...age, action: e.target.value as "ALERT" | "KICK" } })}>
                <option value="ALERT">Nur alarmieren</option><option value="KICK">Kicken</option>
              </NativeSelect>
            </FormRow>
          </div>
        </Panel>
        <Panel title="Spam">
          <div className="space-y-4">
            <ToggleRow label="Spam-Schutz" checked={spam.enabled} onChange={(v) => set({ spam: { ...spam, enabled: v } })} />
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Nachrichten" value={spam.messages} min={3} max={30} onChange={(v) => set({ spam: { ...spam, messages: v } })} />
              <NumberField label="in" suffix="Sek." value={spam.windowSec} min={2} max={60} onChange={(v) => set({ spam: { ...spam, windowSec: v } })} />
            </div>
            <NumberField label="Timeout" suffix="Min." value={spam.timeoutMin} min={1} max={40320} onChange={(v) => set({ spam: { ...spam, timeoutMin: v } })} />
          </div>
        </Panel>
        <Panel title="Massen-Erwähnungen">
          <div className="space-y-4">
            <ToggleRow label="Schutz aktiv" checked={mentions.enabled} onChange={(v) => set({ mentions: { ...mentions, enabled: v } })} />
            <NumberField label="Max. Erwähnungen pro Nachricht" value={mentions.max} min={2} max={50} onChange={(v) => set({ mentions: { ...mentions, max: v } })} />
            <NumberField label="Timeout" suffix="Min." value={mentions.timeoutMin} min={1} max={40320} onChange={(v) => set({ mentions: { ...mentions, timeoutMin: v } })} />
          </div>
        </Panel>
      </div>
      <SaveBar onSave={save} pending={pending} dirty={dirty} onPublish={publish} publishing={publishing} hint={publishHint} />
    </div>
  );
}
