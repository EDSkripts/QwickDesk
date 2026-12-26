"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { ListChecks, Loader2, Save, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { FormRow } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { Panel } from "@/components/common/page";
import type { ModuleConfig } from "@/lib/bot/modules";
import { ChannelSelect, ColorField, RoleMulti, StatusNote, ToggleRow, type Channel, type DRole } from "../../bot/ui";
import { DiscordEmbed, DiscordMessage } from "../../bot/preview";
import { publishApplicationPanel, saveApplicationPanel } from "./actions";

type Cfg = ModuleConfig<"applications">;
type Position = { id: string; name: string; description: string | null; questions: number };

export function PanelEditor({ initial, enabled: initialEnabled, posted, inboxChannelId, pingRoleIds, channels, roles, positions }: {
  initial: Cfg; enabled: boolean; posted: boolean; inboxChannelId: string | null; pingRoleIds: string[]; channels: Channel[]; roles: DRole[]; positions: Position[];
}) {
  const [cfg, setCfg] = useState<Cfg>(initial);
  const [enabled, setEnabled] = useState(initialEnabled);
  const [inbox, setInbox] = useState<string | null>(inboxChannelId);
  const [ping, setPing] = useState<string[]>(pingRoleIds);
  const [dirty, setDirty] = useState(false);
  const saveA = useAction();
  const pubA = useAction();
  const touch = () => setDirty(true);
  const set = (patch: Partial<Cfg>) => { setCfg((c) => ({ ...c, ...patch })); touch(); };
  const payload = () => ({ config: cfg, enabled, inboxChannelId: inbox, pingRoleIds: ping });
  const busy = saveA.pending || pubA.pending;
  const noForm = positions.filter((p) => p.questions === 0);

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
      <div className="min-w-0 space-y-5">
        <Panel title="Status">
          <label className="flex items-start justify-between gap-4">
            <span>
              <span className="block text-sm font-medium">{t("Bewerbungen über Discord annehmen")}</span>
              <span className="block text-xs text-muted-foreground">{t("Aus: Der Knopf im Panel antwortet „Bewerbungen sind im Moment geschlossen“. Der Befehl /bewerbung bleibt davon unberührt.")}</span>
            </span>
            <Switch checked={enabled} onCheckedChange={(v) => { setEnabled(v); touch(); }} />
          </label>
        </Panel>

        <Panel title="Panel in Discord" description={t("Die feste Nachricht mit dem Knopf, über den sich User bewerben.")}>
          <div className="space-y-4">
            <FormRow label={t("Kanal für das Panel")} hint={t("Am besten ein Kanal, in dem User lesen, aber nicht schreiben dürfen, z. B. #bewerbungen.")}>
              <ChannelSelect value={cfg.channelId} onChange={(v) => set({ channelId: v })} channels={channels} />
            </FormRow>
            <FormRow label={t("Überschrift")}><Input value={cfg.panelTitle} onChange={(e) => set({ panelTitle: e.target.value })} maxLength={256} /></FormRow>
            <FormRow label={t("Text im Panel")} hint={t("Discord-Formatierung möglich: **fett**, *kursiv*, Zeilenumbrüche.")}>
              <Textarea value={cfg.panelText} onChange={(e) => set({ panelText: e.target.value })} rows={8} maxLength={1500} />
            </FormRow>
            <FormRow label={t("Beschriftung des Knopfs")}><Input value={cfg.panelButton} onChange={(e) => set({ panelButton: e.target.value })} maxLength={80} /></FormRow>
            <ColorField label={t("Farbe")} value={cfg.color} onChange={(v) => set({ color: v })} />
            <ToggleRow label={t("Offene Positionen im Panel anzeigen")} hint={t("Die Liste aktualisiert sich von selbst, wenn du Positionen änderst.")} checked={cfg.showPositions} onChange={(v) => set({ showPositions: v })} />
          </div>
        </Panel>

        <Panel title={t("Eingang für das Team")} description={t("Hier landen neue Bewerbungen – mit Knöpfen zum Annehmen, Ablehnen und „In Prüfung“.")}>
          <div className="space-y-4">
            <FormRow label={t("Kanal für neue Bewerbungen")} hint={t("Nur für das Team sichtbar. Ohne Kanal erscheinen Bewerbungen nur hier im Dashboard.")}>
              <ChannelSelect value={inbox} onChange={(v) => { setInbox(v); touch(); }} channels={channels} />
            </FormRow>
            <FormRow label={t("Rollen anpingen bei neuer Bewerbung")}><RoleMulti value={ping} onChange={(v) => { setPing(v); touch(); }} roles={roles} /></FormRow>
          </div>
        </Panel>

        <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-end gap-3 rounded-xl border bg-background/85 px-4 py-3 backdrop-blur sm:flex-nowrap">
          <div className="mr-auto min-w-0 flex-1 text-xs text-muted-foreground">
            <div>{dirty ? t("Ungespeicherte Änderungen") : t("Alle Änderungen gespeichert")}</div>
            <div className="hidden truncate sm:block">{t("„Veröffentlichen“ speichert und postet bzw. aktualisiert das Panel im gewählten Kanal.")}</div>
          </div>
          <Button className="shrink-0" variant="outline" disabled={busy || !dirty} onClick={() => saveA.run(() => saveApplicationPanel(payload()), { onSuccess: () => setDirty(false) })}>
            {saveA.pending ? <Loader2 className="animate-spin" /> : <Save />} {t("Speichern")}
          </Button>
          <Button className="shrink-0" disabled={busy} onClick={() => pubA.run(() => publishApplicationPanel(payload()), { onSuccess: () => setDirty(false) })}>
            {pubA.pending ? <Loader2 className="animate-spin" /> : <Send />} {dirty ? t("Speichern & veröffentlichen") : posted ? t("Panel aktualisieren") : t("Panel veröffentlichen")}
          </Button>
        </div>
      </div>

      <div className="space-y-5 xl:sticky xl:top-20 xl:self-start">
        <Panel title={t("Vorschau")}>
          <DiscordMessage>
            <DiscordEmbed
              color={cfg.color}
              title={cfg.panelTitle}
              description={cfg.panelText}
              fields={cfg.showPositions ? [{ name: t("Offene Positionen"), value: positions.length ? positions.map((p) => `• **${p.name}**${p.description ? ` – ${p.description}` : ""}`).join("\n") : t("Im Moment sind keine Positionen offen.") }] : undefined}
            />
            <div className="mt-2">
              <span className="inline-flex items-center gap-1.5 rounded-[3px] bg-[#5865f2] px-4 py-1.5 text-sm font-medium text-white">📋 {cfg.panelButton || t("Jetzt bewerben")}</span>
            </div>
          </DiscordMessage>
          <p className="mt-3 text-xs text-muted-foreground">{posted ? t("Das Panel ist in Discord gepostet.") : t("Noch nicht gepostet.")}</p>
        </Panel>

        <Panel title={t("Positionen & Formular")}>
          {positions.length === 0 ? (
            <StatusNote tone="warning">{t("Es ist keine Position aktiv. Ohne Position kann sich niemand bewerben – der Knopf im Panel ist dann ausgegraut.")}</StatusNote>
          ) : noForm.length > 0 ? (
            <StatusNote tone="warning">{t("Ohne Fragen:")} {noForm.map((p) => p.name).join(", ")}{t(". Für diese Positionen ist noch kein Formular eingerichtet.")}</StatusNote>
          ) : (
            <StatusNote tone="success">{positions.length} {positions.length === 1 ? t("Position ist") : t("Positionen sind")} {t("offen, alle mit Formular.")}</StatusNote>
          )}
          <Button asChild variant="outline" className="mt-3"><Link href="/applications/form"><ListChecks /> {t("Positionen und Fragen bearbeiten")}</Link></Button>
        </Panel>
      </div>
    </div>
  );
}
