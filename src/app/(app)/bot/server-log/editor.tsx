"use client";

import { Switch } from "@/components/ui/switch";
import { t } from "@/lib/i18n";
import { FormRow } from "@/components/common/form";
import { Panel } from "@/components/common/page";
import { LOG_EVENT_GROUPS, type LogEventKey, type ModuleConfig } from "@/lib/bot/modules";
import { ChannelMulti, ChannelSelect, SaveBar, ToggleRow, useModuleConfig, type Channel } from "../ui";

type Cfg = ModuleConfig<"serverLog">;

export function ServerLogEditor({ initial, channels }: { initial: Cfg; channels: Channel[] }) {
  const { cfg, set, save, pending, dirty, publish, publishing, publishHint } = useModuleConfig<Cfg>("serverLog", initial);
  const toggle = (k: LogEventKey, v: boolean) => set({ events: { ...cfg.events, [k]: v } });
  const setGroup = (keys: readonly { key: LogEventKey }[], v: boolean) => set({ events: { ...cfg.events, ...Object.fromEntries(keys.map((e) => [e.key, v])) } });
  return (
    <div className="space-y-5">
      <Panel title={t("Kanäle")} description={t("Moderations-Ereignisse landen im Moderator-Kanal, alles andere im Log-Kanal. Ohne Moderator-Kanal geht alles in den Log-Kanal.")}>
        <div className="grid gap-4 lg:grid-cols-2">
          <FormRow label={t("Log-Kanal")}><ChannelSelect value={cfg.channelId} onChange={(v) => set({ channelId: v })} channels={channels} /></FormRow>
          <FormRow label={t("Moderator-Kanal")}><ChannelSelect value={cfg.modChannelId} onChange={(v) => set({ modChannelId: v })} channels={channels} none={t("— wie Log-Kanal —")} /></FormRow>
          <ToggleRow label={t("Nachrichten anderer Bots ignorieren")} checked={cfg.ignoreBots} onChange={(v) => set({ ignoreBots: v })} />
          <FormRow label={t("Diese Kanäle bzw. Kategorien nicht protokollieren")} hint={t("Ticket-, Statistik- und temporäre Kanäle werden automatisch ausgelassen.")}>
            <ChannelMulti value={cfg.ignoredChannelIds} onChange={(v) => set({ ignoredChannelIds: v })} channels={channels} kind="any" />
          </FormRow>
        </div>
        <div className="mt-4">
          <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-warning">{t("Damit im Log steht,")} <b>{t("wer")}</b> {t("etwas getan hat (Bann, Timeout, Rolle, Kanal …), braucht die Bot-Rolle in Discord das Recht „Audit-Log anzeigen“. Ohne das Recht steht dort „unbekannt“.")}</p>
        </div>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2 2xl:grid-cols-3">
        {LOG_EVENT_GROUPS.map((g) => {
          const all = g.events.every((e) => cfg.events[e.key]);
          return (
            <Panel key={g.key} title={g.label} description={"mod" in g && g.mod ? t("→ Moderator-Kanal") : undefined}
              actions={<label className="flex items-center gap-2 text-xs text-muted-foreground">{t("alle")} <Switch checked={all} onCheckedChange={(v) => setGroup(g.events, v)} /></label>}>
              <ul className="space-y-2.5">
                {g.events.map((e) => (
                  <li key={e.key}>
                    <label className="flex cursor-pointer items-center gap-3 text-sm">
                      <Switch checked={cfg.events[e.key]} onCheckedChange={(v) => toggle(e.key, v)} />
                      <span className={cfg.events[e.key] ? "" : "text-muted-foreground"}>{e.label}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </Panel>
          );
        })}
      </div>
      <SaveBar onSave={save} pending={pending} dirty={dirty} onPublish={publish} publishing={publishing} hint={publishHint} />
    </div>
  );
}
