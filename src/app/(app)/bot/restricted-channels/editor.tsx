"use client";

import { FormRow } from "@/components/common/form";
import { t } from "@/lib/i18n";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/common/page";
import { fillTemplate, type ModuleConfig } from "@/lib/bot/modules";
import { allowedLabel } from "@/lib/bot/restricted";
import { ChannelSelect, ListSection, NumberField, RoleMulti, SaveBar, StatusNote, TemplateField, ToggleRow, newId, useModuleConfig, type Channel, type DRole } from "../ui";
import { DiscordMessage } from "../preview";

type Cfg = ModuleConfig<"restrictedChannels">;
type Rule = Cfg["channels"][number];

function Chip({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm has-checked:border-white/25 has-checked:bg-white/[0.07]">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-white" /> {label}
    </label>
  );
}

export function RestrictedEditor({ initial, channels, roles }: { initial: Cfg; channels: Channel[]; roles: DRole[] }) {
  const { cfg, set, save, pending, dirty, publish, publishing, publishHint } = useModuleConfig<Cfg>("restrictedChannels", initial);
  const setRule = (i: number, patch: Partial<Rule>) => set({ channels: cfg.channels.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const first = cfg.channels[0];
  const channelName = channels.find((c) => c.id === first?.channelId)?.name ?? "screenshots";
  const preview = fillTemplate(cfg.message, { user: t("@Mitglied"), username: "mitglied", channel: `#${channelName}`, allowed: first ? allowedLabel(first) : t("Bilder"), server: t("Mein Server") });

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
      <div className="space-y-5">
        <ListSection<Rule>
          title={t("Eingeschränkte Kanäle")}
          description={t("Kanäle, in denen nur Bilder, nur Videos oder nur Befehle erlaubt sind. Alle anderen Nachrichten löscht der Bot automatisch.")}
          items={cfg.channels}
          addLabel={t("Kanal hinzufügen")}
          empty={t("Noch kein Kanal eingeschränkt.")}
          onAdd={() => set({ channels: [...cfg.channels, { id: newId(), channelId: null, commands: false, images: true, videos: false }] })}
          onRemove={(i) => set({ channels: cfg.channels.filter((_, j) => j !== i) })}
          render={(r, i) => (
            <div className="space-y-3 pr-8">
              <FormRow label={t("Kanal")}><ChannelSelect value={r.channelId} onChange={(v) => setRule(i, { channelId: v })} channels={channels} /></FormRow>
              <div className="flex flex-wrap gap-2">
                <Chip label={t("Befehle")} checked={r.commands} onChange={(v) => setRule(i, { commands: v })} />
                <Chip label={t("Bilder")} checked={r.images} onChange={(v) => setRule(i, { images: v })} />
                <Chip label="Videos" checked={r.videos} onChange={(v) => setRule(i, { videos: v })} />
              </div>
              {!r.commands && !r.images && !r.videos && <StatusNote tone="warning">{t("Nichts erlaubt – der Bot würde jede Nachricht löschen.")}</StatusNote>}
              {cfg.channels.some((o, j) => j !== i && o.channelId && o.channelId === r.channelId) && <StatusNote tone="warning">{t("Dieser Kanal ist doppelt eingetragen.")}</StatusNote>}
            </div>
          )}
        />
        <Panel title={t("Zusätzliche Einstellungen")} description={t("Was passiert, wenn der Bot eine Nachricht löscht")}>
          <div className="space-y-3">
            <ToggleRow label={t("Nachricht an den Autor über die Löschung senden")} hint={t("Per DM, inklusive seines gelöschten Textes – so geht nichts verloren.")} checked={cfg.dmAuthor} onChange={(v) => set({ dmAuthor: v })} />
            <ToggleRow label={t("Antwort im Kanal beim Löschen einer Nachricht")} hint={t("Kurzer Hinweis im Kanal, der sich nach einigen Sekunden selbst löscht.")} checked={cfg.replyInChannel} onChange={(v) => set({ replyInChannel: v })} />
            {cfg.replyInChannel && <NumberField label={t("Hinweis im Kanal löschen nach")} suffix={t("Sekunden")} value={cfg.replyDeleteAfter} min={3} max={120} onChange={(v) => set({ replyDeleteAfter: v })} />}
            {(cfg.dmAuthor || cfg.replyInChannel) && <TemplateField label={t("Text des Hinweises")} value={cfg.message} onChange={(v) => set({ message: v })} vars={["user", "username", "channel", "allowed", "server"]} rows={3} max={500} />}
            <FormRow label={t("Befehls-Präfixe")} hint={t("Nachrichten, die damit beginnen, zählen als Befehl. Mehrere mit Leerzeichen trennen, z. B. „! ?“. Slash-Befehle (/) sind immer erlaubt.")}>
              <Input value={cfg.commandPrefixes} onChange={(e) => set({ commandPrefixes: e.target.value })} maxLength={20} />
            </FormRow>
            <ToggleRow label={t("Team ausnehmen")} hint={t("Mitglieder mit „Nachrichten verwalten“ dürfen in diesen Kanälen alles schreiben.")} checked={cfg.exemptStaff} onChange={(v) => set({ exemptStaff: v })} />
            <FormRow label={t("Zusätzlich ausgenommene Rollen")}><RoleMulti value={cfg.exemptRoleIds} onChange={(v) => set({ exemptRoleIds: v })} roles={roles} /></FormRow>
          </div>
        </Panel>
        <SaveBar onSave={save} pending={pending} dirty={dirty} onPublish={publish} publishing={publishing} hint={publishHint} />
      </div>
      <div className="space-y-5 xl:sticky xl:top-20 xl:self-start">
        <Panel title={t("Vorschau des Hinweises")}>
          {cfg.dmAuthor || cfg.replyInChannel ? <DiscordMessage><p className="whitespace-pre-wrap text-sm">{preview}</p></DiscordMessage> : <StatusNote>{t("Kein Hinweis – Nachrichten werden still gelöscht.")}</StatusNote>}
        </Panel>
        <Panel title={t("Gut zu wissen")}>
          <ul className="list-disc space-y-1.5 pl-4 text-sm text-muted-foreground">
            <li>{t("Ein Bild mit Bildunterschrift ist erlaubt – nur reiner Text wird gelöscht.")}</li>
            <li>{t("Bilder und Videos zählen auch als Link (z. B. auf .png, .gif oder .mp4).")}</li>
            <li>{t("Der Bot braucht im Kanal das Recht „Nachrichten verwalten“.")}</li>
          </ul>
        </Panel>
      </div>
    </div>
  );
}
