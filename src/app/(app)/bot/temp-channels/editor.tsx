"use client";

import { Input } from "@/components/ui/input";
import { t } from "@/lib/i18n";
import { FormRow } from "@/components/common/form";
import { Panel } from "@/components/common/page";
import type { ModuleConfig } from "@/lib/bot/modules";
import { ChannelSelect, ListSection, NumberField, SaveBar, ToggleRow, newId, useModuleConfig, type Channel } from "../ui";

type Cfg = ModuleConfig<"tempChannels">;

export function TempChannelsEditor({ initial, channels, active }: { initial: Cfg; channels: Channel[]; active: number }) {
  const { cfg, set, save, pending, dirty, publish, publishing, publishHint } = useModuleConfig<Cfg>("tempChannels", initial);
  const up = (i: number, p: Partial<Cfg["hubs"][number]>) => set({ hubs: cfg.hubs.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  return (
    <div className="space-y-5">
      <Panel title="Join to create" description={t("Betritt ein Mitglied einen „Hub“-Sprachkanal, erstellt der Bot einen eigenen Kanal und verschiebt es dorthin. Ist der Kanal leer, wird er gelöscht. Aktuell aktiv: {0}", active)}>
        <p className="text-xs text-muted-foreground">{t("Platzhalter für den Namen:")} <code>{"{user}"}</code> {t("Anzeigename,")} <code>{"{username}"}</code> {t("Nutzername,")} <code>{"{count}"}</code> {t("laufende Nummer. Der Bot braucht „Kanäle verwalten“ und „Mitglieder verschieben“.")}</p>
      </Panel>
      <ListSection
        title="Hubs" description={`${cfg.hubs.length}/10`} items={cfg.hubs} addLabel="Hub" empty={t("Noch keine Hubs.")}
        onAdd={() => cfg.hubs.length < 10 && set({ hubs: [...cfg.hubs, { id: newId(), hubChannelId: "", categoryId: null, nameTemplate: "🔊 {user}", userLimit: 0, ownerCanManage: true }] })}
        onRemove={(i) => set({ hubs: cfg.hubs.filter((_, j) => j !== i) })}
        render={(h, i) => (
          <div className="grid gap-3 pr-8 lg:grid-cols-2">
            <FormRow label={t("Hub-Sprachkanal")}><ChannelSelect value={h.hubChannelId || null} onChange={(v) => up(i, { hubChannelId: v ?? "" })} channels={channels} kind="voice" /></FormRow>
            <FormRow label={t("Kategorie für neue Kanäle")} hint={t("Leer = Kategorie des Hubs")}><ChannelSelect value={h.categoryId} onChange={(v) => up(i, { categoryId: v })} channels={channels} kind="category" none={t("— wie Hub —")} /></FormRow>
            <FormRow label={t("Name-Vorlage")}><Input value={h.nameTemplate} onChange={(e) => up(i, { nameTemplate: e.target.value })} maxLength={90} /></FormRow>
            <NumberField label={t("Personenlimit")} hint="0 = unbegrenzt" value={h.userLimit} min={0} max={99} onChange={(v) => up(i, { userLimit: v })} />
            <div className="lg:col-span-2"><ToggleRow label={t("Ersteller darf den Kanal verwalten")} hint={t("Umbenennen, Limit ändern, Mitglieder verschieben")} checked={h.ownerCanManage} onChange={(v) => up(i, { ownerCanManage: v })} /></div>
          </div>
        )}
      />
      <SaveBar onSave={save} pending={pending} dirty={dirty} onPublish={publish} publishing={publishing} hint={publishHint} />
    </div>
  );
}
