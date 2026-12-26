"use client";

import { Input } from "@/components/ui/input";
import { t } from "@/lib/i18n";
import { FormRow } from "@/components/common/form";
import { Panel } from "@/components/common/page";
import { fillTemplate, type ModuleConfig } from "@/lib/bot/modules";
import { ChannelSelect, ColorField, ImagePicker, RoleMulti, SaveBar, TemplateField, ToggleRow, useModuleConfig, type Asset, type Channel, type DRole } from "../ui";
import { DiscordEmbed, DiscordMarkdown, DiscordMessage } from "../preview";
import { CardPreview, CardSettings } from "./card-editor";

type Cfg = ModuleConfig<"welcome">;
const VARS = ["user", "username", "server", "memberCount"];

export function WelcomeEditor({ initial, channels, roles, assets, serverName, memberCount }: {
  initial: Cfg; channels: Channel[]; roles: DRole[]; assets: Asset[]; serverName: string; memberCount: number;
}) {
  const { cfg, set, save, pending, dirty, publish, publishing, publishHint } = useModuleConfig<Cfg>("welcome", initial);
  const w = cfg.welcome, g = cfg.goodbye, dm = cfg.dm;
  const vars = { user: t("@NeuesMitglied"), username: t("NeuesMitglied"), server: serverName, memberCount: memberCount + 1 };
  const image = w.imageAssetId ? `/api/bot/assets/${w.imageAssetId}` : null;

  return (
    <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_440px]">
      <div className="space-y-5">
        <Panel title={t("Begrüßung")}>
          <div className="space-y-4">
            <ToggleRow label={t("Begrüßungsnachricht senden")} checked={w.enabled} onChange={(v) => set({ welcome: { ...w, enabled: v } })} />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormRow label={t("Kanal")}><ChannelSelect value={w.channelId} onChange={(v) => set({ welcome: { ...w, channelId: v } })} channels={channels} /></FormRow>
              <ToggleRow label={t("Als Embed senden")} checked={w.embed} onChange={(v) => set({ welcome: { ...w, embed: v } })} />
            </div>
            {w.embed && (
              <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
                <FormRow label={t("Titel")}><Input value={w.title} onChange={(e) => set({ welcome: { ...w, title: e.target.value } })} maxLength={200} /></FormRow>
                <ColorField label={t("Farbe")} value={w.color} onChange={(v) => set({ welcome: { ...w, color: v } })} />
              </div>
            )}
            <TemplateField label={t("Nachricht")} value={w.message} onChange={(v) => set({ welcome: { ...w, message: v } })} vars={VARS} />
            {w.embed && (
              <>
                <ToggleRow label={t("Profilbild des Mitglieds anzeigen")} checked={w.showAvatar} onChange={(v) => set({ welcome: { ...w, showAvatar: v } })} />
                {!cfg.card.enabled && <ImagePicker label={t("Bild unter der Nachricht (optional)")} value={w.imageAssetId} onChange={(v) => set({ welcome: { ...w, imageAssetId: v } })} assets={assets} />}
              </>
            )}
          </div>
        </Panel>

        <Panel title={t("Willkommenskarte")} description={t("Ein Bild mit Profilbild, Name und Mitgliedsnummer – wird mit der Begrüßung gesendet.")}>
          <CardSettings card={cfg.card} onChange={(card) => set({ card })} assets={assets} />
        </Panel>

        <Panel title={t("Private Nachricht an neue Mitglieder")}>
          <div className="space-y-4">
            <ToggleRow label="DM senden" hint={t("Wird nicht zugestellt, wenn das Mitglied DMs vom Server deaktiviert hat.")} checked={dm.enabled} onChange={(v) => set({ dm: { ...dm, enabled: v } })} />
            {dm.enabled && <TemplateField label={t("Nachricht")} value={dm.message} onChange={(v) => set({ dm: { ...dm, message: v } })} vars={VARS} />}
          </div>
        </Panel>

        <Panel title={t("Abschied")}>
          <div className="space-y-4">
            <ToggleRow label={t("Abschiedsnachricht senden")} checked={g.enabled} onChange={(v) => set({ goodbye: { ...g, enabled: v } })} />
            <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto]">
              <FormRow label={t("Kanal")}><ChannelSelect value={g.channelId} onChange={(v) => set({ goodbye: { ...g, channelId: v } })} channels={channels} /></FormRow>
              <ToggleRow label={t("Als Embed")} checked={g.embed} onChange={(v) => set({ goodbye: { ...g, embed: v } })} />
              {g.embed && <ColorField label={t("Farbe")} value={g.color} onChange={(v) => set({ goodbye: { ...g, color: v } })} />}
            </div>
            <TemplateField label={t("Nachricht")} value={g.message} onChange={(v) => set({ goodbye: { ...g, message: v } })} vars={VARS} />
          </div>
        </Panel>

        <Panel title={t("Rollen beim Beitritt")} description={t("Die Bot-Rolle muss in Discord über diesen Rollen stehen. Bei aktivem Captcha werden die Rollen erst nach der Verifizierung vergeben.")}>
          <div className="grid gap-4 lg:grid-cols-2">
            <FormRow label={t("Für neue Mitglieder")}><RoleMulti value={cfg.autoRoleIds} onChange={(v) => set({ autoRoleIds: v })} roles={roles} /></FormRow>
            <FormRow label={t("Für neue Bots")}><RoleMulti value={cfg.botRoleIds} onChange={(v) => set({ botRoleIds: v })} roles={roles} /></FormRow>
          </div>
        </Panel>
      </div>

      <div className="space-y-5 2xl:sticky 2xl:top-20 2xl:self-start">
        <Panel title={t("Vorschau: Begrüßung")}>
          <DiscordMessage>
            {w.embed ? (
              <DiscordEmbed color={w.color} title={fillTemplate(w.title, vars)} description={fillTemplate(w.message, vars)} image={cfg.card.enabled ? null : image} thumbnail={w.showAvatar && !cfg.card.enabled ? "/brand/qwickdesk-zeichen.png" : null} footer={t("{0} · Mitglied #{1}", serverName, vars.memberCount)} />
            ) : (
              <DiscordMarkdown text={fillTemplate(w.message, vars)} />
            )}
            <div className="mt-2"><CardPreview card={cfg.card} serverName={serverName} memberCount={memberCount} /></div>
          </DiscordMessage>
        </Panel>
        {g.enabled && (
          <Panel title={t("Vorschau: Abschied")}>
            <DiscordMessage>
              {g.embed ? <DiscordEmbed color={g.color} description={fillTemplate(g.message, { ...vars, memberCount })} /> : <DiscordMarkdown text={fillTemplate(g.message, { ...vars, memberCount })} />}
            </DiscordMessage>
          </Panel>
        )}
      </div>
      <div className="2xl:col-span-2"><SaveBar onSave={save} pending={pending} dirty={dirty} onPublish={publish} publishing={publishing} hint={publishHint} /></div>
    </div>
  );
}
