"use client";

import { Send } from "lucide-react";
import { t } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormRow } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { Panel } from "@/components/common/page";
import { fillTemplate, type ModuleConfig } from "@/lib/bot/modules";
import { ChannelSelect, ColorField, NumberField, RoleSelect, SaveBar, TemplateField, useModuleConfig, type Channel, type DRole } from "../ui";
import { DiscordEmbed, DiscordMessage } from "../preview";
import { publishCaptchaPanel } from "../actions";

type Cfg = ModuleConfig<"captcha">;

export function CaptchaEditor({ initial, channels, roles }: { initial: Cfg; channels: Channel[]; roles: DRole[] }) {
  const { cfg, set, save, pending, dirty, publish, publishing, publishHint } = useModuleConfig<Cfg>("captcha", initial);
  const { run, pending: pubPending } = useAction();
  return (
    <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_440px]">
      <div className="space-y-5">
        <Panel title={t("Ablauf")} description={t("Neue Mitglieder erhalten die Rolle „Unverifiziert“, sehen nur den Verifizierungskanal und lösen dort ein Bild-Captcha. Danach bekommen sie die Mitglieder-Rolle und die Beitrittsrollen aus „Begrüßung“.")}>
          <div className="grid gap-4 lg:grid-cols-3">
            <FormRow label={t("Verifizierungskanal")}><ChannelSelect value={cfg.verifyChannelId} onChange={(v) => set({ verifyChannelId: v })} channels={channels} /></FormRow>
            <FormRow label={t("Rolle „Unverifiziert“")} hint={t("Darf nur den Verifizierungskanal sehen")}><RoleSelect value={cfg.unverifiedRoleId} onChange={(v) => set({ unverifiedRoleId: v })} roles={roles} /></FormRow>
            <FormRow label={t("Rolle nach Verifizierung")}><RoleSelect value={cfg.verifiedRoleId} onChange={(v) => set({ verifiedRoleId: v })} roles={roles} /></FormRow>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <NumberField label={t("Code-Länge")} suffix={t("Zeichen")} value={cfg.length} min={4} max={8} onChange={(v) => set({ length: v })} />
            <NumberField label={t("Versuche")} value={cfg.attempts} min={1} max={10} onChange={(v) => set({ attempts: v })} />
            <NumberField label={t("Kicken nach")} suffix={t("Min.")} hint="0 = nie" value={cfg.kickAfterMinutes} min={0} max={10080} onChange={(v) => set({ kickAfterMinutes: v })} />
          </div>
        </Panel>
        <Panel title={t("Nachricht im Verifizierungskanal")} actions={<Button size="sm" variant="secondary" disabled={pubPending || dirty || !cfg.verifyChannelId} onClick={() => run(() => publishCaptchaPanel({}))}><Send /> {t("Veröffentlichen")}</Button>}>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
              <FormRow label={t("Titel")}><Input value={cfg.title} onChange={(e) => set({ title: e.target.value })} maxLength={200} /></FormRow>
              <ColorField label={t("Farbe")} value={cfg.color} onChange={(v) => set({ color: v })} />
            </div>
            <TemplateField label="Text" value={cfg.message} onChange={(v) => set({ message: v })} vars={["server"]} max={1500} />
            {dirty && <p className="text-xs text-muted-foreground">{t("Erst speichern, dann veröffentlichen.")}</p>}
          </div>
        </Panel>
        <SaveBar onSave={save} pending={pending} dirty={dirty} onPublish={publish} publishing={publishing} hint={publishHint} />
      </div>
      <div className="2xl:sticky 2xl:top-20 2xl:self-start">
        <Panel title={t("Vorschau")}>
          <DiscordMessage>
            <DiscordEmbed color={cfg.color} title={cfg.title} description={fillTemplate(cfg.message, { server: t("Mein Server") })} />
            <span className="inline-block rounded bg-[#248046] px-3 py-1.5 text-sm text-white">{t("✅ Verifizieren")}</span>
          </DiscordMessage>
          <div className="mt-3 text-xs text-muted-foreground">{t("Nach dem Klick erscheint – nur für das Mitglied sichtbar – ein verzerrtes Code-Bild mit Eingabefeld.")}</div>
        </Panel>
      </div>
    </div>
  );
}
