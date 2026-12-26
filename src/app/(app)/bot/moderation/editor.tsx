"use client";

import Link from "next/link";
import { t } from "@/lib/i18n";
import { Textarea } from "@/components/ui/textarea";
import { FormRow, NativeSelect } from "@/components/common/form";
import { Panel } from "@/components/common/page";
import type { ModuleConfig } from "@/lib/bot/modules";
import { ChannelMulti, ChannelSelect, ListSection, NumberField, RoleMulti, SaveBar, ToggleRow, useModuleConfig, type Channel, type DRole } from "../ui";

type Cfg = ModuleConfig<"moderation">;
const ACTIONS = { TIMEOUT: "Timeout", KICK: "Kick", get BAN() { return t("Bann"); } } as const;
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

export function ModerationEditor({ initial, channels, roles }: { initial: Cfg; channels: Channel[]; roles: DRole[] }) {
  const { cfg, set, save, pending, dirty, publish, publishing, publishHint } = useModuleConfig<Cfg>("moderation", initial);
  const f = cfg.filters;
  const setF = (p: Partial<Cfg["filters"]>) => set({ filters: { ...f, ...p } });
  const esc = cfg.escalation.map((e, i) => ({ ...e, id: String(i) }));
  return (
    <div className="space-y-5">
      <Panel title={t("Allgemein")} description={t("Slash-Befehle: /warn, /warnings, /timeout, /untimeout, /kick, /ban, /unban, /clear, /case.")} actions={<Link className="text-sm text-brand hover:underline" href="/moderation">{t("Zur Fallakte →")}</Link>}>
        <div className="grid gap-4 lg:grid-cols-2">
          <FormRow label={t("Mod-Log-Kanal")}><ChannelSelect value={cfg.logChannelId} onChange={(v) => set({ logChannelId: v })} channels={channels} /></FormRow>
          <ToggleRow label={t("Betroffene per DM informieren")} hint={t("Mit Grund und ggf. Dauer")} checked={cfg.dmOnAction} onChange={(v) => set({ dmOnAction: v })} />
          <FormRow label={t("Moderator-Rollen")} hint={t("Dürfen die Befehle nutzen – zusätzlich Discord-Rechte und das Dashboard-Recht „Moderation“")} className="lg:col-span-2">
            <RoleMulti value={cfg.modRoleIds} onChange={(v) => set({ modRoleIds: v })} roles={roles} />
          </FormRow>
        </div>
      </Panel>

      <ListSection
        title={t("Automatische Eskalation")} description={t("Ab einer Anzahl aktiver Verwarnungen greift automatisch eine Strafe.")}
        items={esc} addLabel={t("Stufe")} empty={t("Keine Eskalation – Verwarnungen bleiben ohne Folgen.")}
        onAdd={() => set({ escalation: [...cfg.escalation, { warns: (cfg.escalation.at(-1)?.warns ?? 0) + 2, action: "TIMEOUT", durationMin: 60 }] })}
        onRemove={(i) => set({ escalation: cfg.escalation.filter((_, j) => j !== i) })}
        render={(e, i) => (
          <div className="grid gap-4 pr-8 sm:grid-cols-3">
            <NumberField label={t("Ab Verwarnungen")} value={e.warns} min={1} max={50} onChange={(v) => set({ escalation: cfg.escalation.map((x, j) => (j === i ? { ...x, warns: v } : x)) })} />
            <FormRow label={t("Strafe")}>
              <NativeSelect value={e.action} onChange={(ev) => set({ escalation: cfg.escalation.map((x, j) => (j === i ? { ...x, action: ev.target.value as keyof typeof ACTIONS } : x)) })}>
                {Object.entries(ACTIONS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </NativeSelect>
            </FormRow>
            {e.action === "TIMEOUT" && <NumberField label={t("Dauer")} suffix={t("Min.")} value={e.durationMin} min={1} max={40320} onChange={(v) => set({ escalation: cfg.escalation.map((x, j) => (j === i ? { ...x, durationMin: v } : x)) })} />}
          </div>
        )}
      />

      <Panel title={t("Automatischer Filter")} description={t("Nachrichten werden geprüft, sobald das Modul aktiv ist. Moderatoren sind immer ausgenommen.")}>
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <ToggleRow label={t("Discord-Einladungen blockieren")} checked={f.invites} onChange={(v) => setF({ invites: v })} />
            <ToggleRow label={t("Links blockieren")} hint={t("Außer erlaubte Domains")} checked={f.links} onChange={(v) => setF({ links: v })} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <FormRow label={t("Erlaubte Domains (eine pro Zeile)")}><Textarea rows={4} defaultValue={f.allowedDomains.join("\n")} onChange={(e) => setF({ allowedDomains: lines(e.target.value) })} /></FormRow>
            <FormRow label={t("Verbotene Wörter (eines pro Zeile)")} hint={t("Groß-/Kleinschreibung egal, auch als Wortteil")}><Textarea rows={4} defaultValue={f.badWords.join("\n")} onChange={(e) => setF({ badWords: lines(e.target.value) })} /></FormRow>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormRow label={t("Aktion bei Treffer")}>
              <NativeSelect value={f.action} onChange={(e) => setF({ action: e.target.value as Cfg["filters"]["action"] })}>
                <option value="DELETE">{t("Nur löschen")}</option>
                <option value="DELETE_WARN">{t("Löschen + Verwarnung")}</option>
                <option value="DELETE_TIMEOUT">{t("Löschen + Timeout")}</option>
              </NativeSelect>
            </FormRow>
            {f.action === "DELETE_TIMEOUT" && <NumberField label={t("Timeout-Dauer")} suffix={t("Min.")} value={f.timeoutMin} min={1} max={40320} onChange={(v) => setF({ timeoutMin: v })} />}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <FormRow label={t("Ausgenommene Rollen")}><RoleMulti value={f.exemptRoleIds} onChange={(v) => setF({ exemptRoleIds: v })} roles={roles} /></FormRow>
            <FormRow label={t("Ausgenommene Kanäle")}><ChannelMulti value={f.exemptChannelIds} onChange={(v) => setF({ exemptChannelIds: v })} channels={channels} /></FormRow>
          </div>
        </div>
      </Panel>
      <SaveBar onSave={save} pending={pending} dirty={dirty} onPublish={publish} publishing={publishing} hint={publishHint} />
    </div>
  );
}
