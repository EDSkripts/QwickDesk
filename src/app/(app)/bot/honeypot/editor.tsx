"use client";

import { FormRow, NativeSelect } from "@/components/common/form";
import { Panel } from "@/components/common/page";
import { fmtRelative } from "@/lib/format";
import type { ModuleConfig } from "@/lib/bot/modules";
import { CASE_TYPES, type CaseType } from "@/lib/bot/mod-types";
import { ChannelSelect, NumberField, RoleMulti, SaveBar, StatusNote, TemplateField, ToggleRow, useModuleConfig, type Channel, type DRole } from "../ui";
import { DiscordEmbed, DiscordMessage } from "../preview";

type Cfg = ModuleConfig<"honeypot">;
type Recent = { id: string; number: number; type: string; targetTag: string; createdAt: string };

const ACTIONS: Record<Cfg["action"], { label: string; hint: string }> = {
  SOFTBAN: { label: "Softban (empfohlen)", hint: "Entfernt das Konto und löscht seine Nachrichten. Echte Menschen können über eine neue Einladung wieder beitreten." },
  BAN: { label: "Bann", hint: "Dauerhaft gesperrt, Nachrichten werden gelöscht." },
  KICK: { label: "Kick", hint: "Vom Server entfernt, Nachrichten bleiben stehen." },
  TIMEOUT: { label: "Timeout", hint: "Stummgeschaltet für die eingestellte Dauer." },
};

export function HoneypotEditor({ initial, channels, roles, recent }: { initial: Cfg; channels: Channel[]; roles: DRole[]; recent: Recent[] }) {
  const { cfg, set, save, pending, dirty, publish, publishing, publishHint } = useModuleConfig<Cfg>("honeypot", initial);
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
      <div className="space-y-5">
        <Panel title="So funktioniert es">
          <p className="text-sm text-muted-foreground">
            Lege einen Textkanal an, in den echte Mitglieder nicht schreiben, z. B. <b>#nicht-schreiben</b>. Spam-Bots posten wahllos in jeden Kanal –
            wer hier etwas schreibt, wird automatisch entfernt und im Moderator-Kanal gemeldet. Team-Mitglieder mit Moderationsrechten sind immer ausgenommen.
          </p>
        </Panel>
        <Panel title="Einstellungen">
          <div className="grid gap-4 lg:grid-cols-2">
            <FormRow label="Fallen-Kanal"><ChannelSelect value={cfg.channelId} onChange={(v) => set({ channelId: v })} channels={channels} /></FormRow>
            <FormRow label="Aktion" hint={ACTIONS[cfg.action].hint}>
              <NativeSelect value={cfg.action} onChange={(e) => set({ action: e.target.value as Cfg["action"] })}>
                {Object.entries(ACTIONS).map(([k, a]) => <option key={k} value={k}>{a.label}</option>)}
              </NativeSelect>
            </FormRow>
            {(cfg.action === "BAN" || cfg.action === "SOFTBAN") && (
              <NumberField label="Nachrichten löschen der letzten" suffix="Tage" hint="0 = keine löschen, höchstens 7" value={cfg.deleteDays} min={0} max={7} onChange={(v) => set({ deleteDays: v })} />
            )}
            {cfg.action === "TIMEOUT" && <NumberField label="Timeout-Dauer" suffix="Minuten" value={cfg.timeoutMin} min={1} max={40320} onChange={(v) => set({ timeoutMin: v })} />}
            <FormRow label="Zusätzlich ausgenommene Rollen"><RoleMulti value={cfg.exemptRoleIds} onChange={(v) => set({ exemptRoleIds: v })} roles={roles} /></FormRow>
          </div>
        </Panel>
        <Panel title="Warnhinweis im Kanal">
          <div className="space-y-4">
            <ToggleRow label="Warnhinweis posten" hint="Schützt echte Mitglieder, die den Kanal aus Versehen öffnen. Der Bot hält die Nachricht aktuell." checked={cfg.warning} onChange={(v) => set({ warning: v })} />
            {cfg.warning && <TemplateField label="Text" value={cfg.warningText} onChange={(v) => set({ warningText: v })} vars={[]} rows={4} max={1000} />}
          </div>
        </Panel>
        <SaveBar onSave={save} pending={pending} dirty={dirty} onPublish={publish} publishing={publishing} hint={publishHint} />
      </div>
      <div className="space-y-5 xl:sticky xl:top-20 xl:self-start">
        {cfg.warning && (
          <Panel title="Vorschau">
            <DiscordMessage><DiscordEmbed color="#f0525f" description={cfg.warningText} /></DiscordMessage>
          </Panel>
        )}
        <Panel title="Zuletzt ausgelöst">
          {recent.length === 0 ? <StatusNote>Noch nicht ausgelöst.</StatusNote> : (
            <ul className="space-y-2 text-sm">
              {recent.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2">
                  <span>{CASE_TYPES[r.type as CaseType]?.icon} #{r.number} · {r.targetTag}</span>
                  <span className="text-xs text-muted-foreground">{fmtRelative(new Date(r.createdAt))}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
