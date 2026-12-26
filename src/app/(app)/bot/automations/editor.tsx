"use client";

import { Input } from "@/components/ui/input";
import { t } from "@/lib/i18n";
import { FormRow, NativeSelect } from "@/components/common/form";
import type { ModuleConfig } from "@/lib/bot/modules";
import { ChannelMulti, ChannelSelect, ColorField, ListSection, NumberField, SaveBar, TemplateField, ToggleRow, newId, useModuleConfig, type Channel, type DRole } from "../ui";

type Cfg = ModuleConfig<"automations">;
type Resp = Cfg["autoResponders"][number];
type Sched = Cfg["scheduled"][number];
const DAYS = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];

export function AutomationsEditor({ initial, channels }: { initial: Cfg; channels: Channel[]; roles: DRole[] }) {
  const { cfg, set, save, pending, dirty, publish, publishing, publishHint } = useModuleConfig<Cfg>("automations", initial);
  const upR = (i: number, p: Partial<Resp>) => set({ autoResponders: cfg.autoResponders.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const upS = (i: number, p: Partial<Sched>) => set({ scheduled: cfg.scheduled.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  return (
    <div className="space-y-5">
      <ListSection
        title={t("Auto-Antworten")} description={t("Der Bot antwortet automatisch, wenn eine Nachricht ein Schlüsselwort enthält (max. 1× pro Minute und Kanal).")}
        items={cfg.autoResponders} addLabel={t("Auto-Antwort")} empty={t("Noch keine Auto-Antworten.")}
        onAdd={() => set({ autoResponders: [...cfg.autoResponders, { id: newId(), trigger: "", match: "contains", response: "", reply: true, channelIds: [], enabled: true }] })}
        onRemove={(i) => set({ autoResponders: cfg.autoResponders.filter((_, j) => j !== i) })}
        render={(r, i) => (
          <div className="space-y-3 pr-8">
            <div className="grid gap-3 sm:grid-cols-[1fr_200px_auto]">
              <FormRow label={t("Schlüsselwort")}><Input value={r.trigger} onChange={(e) => upR(i, { trigger: e.target.value })} maxLength={100} placeholder={t("z. B. wie installiere ich")} /></FormRow>
              <FormRow label={t("Treffer wenn Nachricht …")}>
                <NativeSelect value={r.match} onChange={(e) => upR(i, { match: e.target.value as Resp["match"] })}>
                  <option value="contains">{t("… es enthält")}</option><option value="startsWith">{t("… damit beginnt")}</option><option value="exact">{t("… genau so lautet")}</option>
                </NativeSelect>
              </FormRow>
              <div className="self-end"><ToggleRow label={t("Aktiv")} checked={r.enabled} onChange={(v) => upR(i, { enabled: v })} /></div>
            </div>
            <TemplateField label={t("Antwort")} value={r.response} onChange={(v) => upR(i, { response: v })} vars={["user", "channel", "server"]} rows={2} />
            <div className="grid gap-3 lg:grid-cols-[auto_1fr]">
              <ToggleRow label={t("Als Antwort auf die Nachricht")} checked={r.reply} onChange={(v) => upR(i, { reply: v })} />
              <FormRow label={t("Nur in diesen Kanälen (leer = überall)")}><ChannelMulti value={r.channelIds} onChange={(v) => upR(i, { channelIds: v })} channels={channels} /></FormRow>
            </div>
          </div>
        )}
      />

      <ListSection
        title={t("Geplante Nachrichten")} description={t("Zeitzone: {0}", cfg.timezone)}
        items={cfg.scheduled} addLabel={t("Geplante Nachricht")} empty={t("Noch keine geplanten Nachrichten.")}
        onAdd={() => set({ scheduled: [...cfg.scheduled, { id: newId(), channelId: channels.find((c) => c.type === "text")?.id ?? "", message: "", embed: false, color: "#3f90ff", schedule: { type: "daily", time: "12:00", weekday: 1, everyHours: 24 }, enabled: true }] })}
        onRemove={(i) => set({ scheduled: cfg.scheduled.filter((_, j) => j !== i) })}
        render={(s, i) => (
          <div className="space-y-3 pr-8">
            <div className="grid gap-3 sm:grid-cols-[1fr_180px_auto]">
              <FormRow label={t("Kanal")}><ChannelSelect value={s.channelId || null} onChange={(v) => upS(i, { channelId: v ?? "" })} channels={channels} /></FormRow>
              <FormRow label={t("Wiederholung")}>
                <NativeSelect value={s.schedule.type} onChange={(e) => upS(i, { schedule: { ...s.schedule, type: e.target.value as Sched["schedule"]["type"] } })}>
                  <option value="daily">{t("Täglich")}</option><option value="weekly">{t("Wöchentlich")}</option><option value="interval">{t("Alle X Stunden")}</option>
                </NativeSelect>
              </FormRow>
              <div className="self-end"><ToggleRow label={t("Aktiv")} checked={s.enabled} onChange={(v) => upS(i, { enabled: v })} /></div>
            </div>
            <div className="flex flex-wrap gap-3">
              {s.schedule.type === "weekly" && (
                <FormRow label={t("Wochentag")}>
                  <NativeSelect value={s.schedule.weekday} onChange={(e) => upS(i, { schedule: { ...s.schedule, weekday: Number(e.target.value) } })}>
                    {DAYS.map((d, n) => <option key={n} value={n}>{t(d)}</option>)}
                  </NativeSelect>
                </FormRow>
              )}
              {s.schedule.type !== "interval" ? (
                <FormRow label={t("Uhrzeit")}><Input type="time" value={s.schedule.time} onChange={(e) => upS(i, { schedule: { ...s.schedule, time: e.target.value } })} className="w-32" /></FormRow>
              ) : (
                <NumberField label={t("Alle")} suffix={t("Stunden")} value={s.schedule.everyHours} min={1} max={168} onChange={(v) => upS(i, { schedule: { ...s.schedule, everyHours: v } })} />
              )}
            </div>
            <TemplateField label={t("Nachricht")} value={s.message} onChange={(v) => upS(i, { message: v })} vars={["server"]} rows={3} />
            <div className="flex flex-wrap items-end gap-3">
              <ToggleRow label={t("Als Embed")} checked={s.embed} onChange={(v) => upS(i, { embed: v })} />
              {s.embed && <ColorField label={t("Farbe")} value={s.color} onChange={(v) => upS(i, { color: v })} />}
            </div>
          </div>
        )}
      />
      <SaveBar onSave={save} pending={pending} dirty={dirty} onPublish={publish} publishing={publishing} hint={publishHint} />
    </div>
  );
}
