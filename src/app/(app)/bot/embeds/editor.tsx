"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
import { Copy, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialogTrigger, FormRow } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { EmptyState, Panel, Pill } from "@/components/common/page";
import { fmtRelative } from "@/lib/format";
import type { EmbedData } from "@/lib/bot/embed-data";
import { ChannelSelect, ColorField, ImagePicker, ToggleRow, type Asset, type Channel } from "../ui";
import { DiscordEmbed, DiscordMarkdown, DiscordMessage } from "../preview";
import { deleteEmbed, saveEmbed } from "./actions";

type Item = { id?: string; name: string; channelId: string | null; messageId?: string | null; sentAt?: string | null; data: EmbedData };
const EMPTY: Item = {
  name: "", channelId: null,
  data: { content: "", title: "", url: "", description: "", color: "#3f90ff", author: "", footer: "", timestamp: false, thumbnailAssetId: null, imageAssetId: null, fields: [] },
};

export function EmbedsEditor({ embeds, channels, assets }: { embeds: Item[]; channels: Channel[]; assets: Asset[] }) {
  const { run, pending } = useAction();
  const [edit, setEdit] = useState<Item | null>(null);
  const channelName = (id: string | null) => channels.find((c) => c.id === id)?.name;

  if (edit) return <EmbedForm initial={edit} channels={channels} assets={assets} onClose={() => setEdit(null)} />;

  return (
    <Panel title={t("Nachrichten")} description={t("Gesendete Nachrichten lassen sich jederzeit bearbeiten – der Bot aktualisiert sie in Discord.")} actions={<Button size="sm" onClick={() => setEdit(EMPTY)}><Plus /> {t("Neue Nachricht")}</Button>}>
      {embeds.length === 0 ? (
        <EmptyState title={t("Noch keine Nachrichten")} description={t("Erstelle Regeln, Infos oder Ankündigungen als gestaltete Embeds.")} />
      ) : (
        <ul className="divide-y">
          {embeds.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  <span className="size-2.5 rounded-full" style={{ background: e.data.color }} /> {e.name}
                  <Pill tone={e.messageId ? "success" : "neutral"}>{e.messageId ? `gesendet${e.sentAt ? ` ${fmtRelative(new Date(e.sentAt))}` : ""}` : t("Entwurf")}</Pill>
                </div>
                <div className="truncate text-xs text-muted-foreground">{e.channelId ? `# ${channelName(e.channelId) ?? e.channelId}` : t("kein Kanal")} · {e.data.title || e.data.description.slice(0, 60) || "—"}</div>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button size="icon-sm" variant="ghost" aria-label={t("Bearbeiten")} onClick={() => setEdit(e)}><Pencil /></Button>
                <Button size="icon-sm" variant="ghost" aria-label={t("Duplizieren")} onClick={() => setEdit({ name: t("{0} (Kopie)", e.name), channelId: e.channelId, data: e.data })}><Copy /></Button>
                <ConfirmDialogTrigger title={t("„{0}“ löschen?", e.name)} description={e.messageId ? t("Die gesendete Nachricht in Discord wird ebenfalls gelöscht.") : undefined} pending={pending} onConfirm={() => run(() => deleteEmbed({ id: e.id!, deleteMessage: true }))}>
                  <Button size="icon-sm" variant="ghost" aria-label={t("Löschen")}><Trash2 /></Button>
                </ConfirmDialogTrigger>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function EmbedForm({ initial, channels, assets, onClose }: { initial: Item; channels: Channel[]; assets: Asset[]; onClose: () => void }) {
  const { run, pending } = useAction();
  const [it, setIt] = useState<Item>(initial);
  const d = it.data;
  const setD = (patch: Partial<EmbedData>) => setIt((c) => ({ ...c, data: { ...c.data, ...patch } }));
  const submit = (send: boolean) => run(() => saveEmbed({ id: it.id, name: it.name, channelId: it.channelId, data: d, send }), { onSuccess: onClose });

  return (
    <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_460px]">
      <div className="space-y-5">
        <Panel title={it.id ? t("Nachricht bearbeiten") : t("Neue Nachricht")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormRow label={t("Interner Name")}><Input value={it.name} onChange={(e) => setIt({ ...it, name: e.target.value })} maxLength={60} placeholder="z. B. Serverregeln" /></FormRow>
            <FormRow label={t("Kanal")} hint={it.messageId ? t("Ein Kanalwechsel sendet die Nachricht im neuen Kanal neu.") : undefined}><ChannelSelect value={it.channelId} onChange={(v) => setIt({ ...it, channelId: v })} channels={channels} /></FormRow>
          </div>
        </Panel>
        <Panel title={t("Inhalt")}>
          <div className="space-y-4">
            <FormRow label={t("Text über dem Embed (optional)")}><Textarea value={d.content} onChange={(e) => setD({ content: e.target.value })} rows={2} maxLength={2000} /></FormRow>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormRow label={t("Autor (optional)")}><Input value={d.author} onChange={(e) => setD({ author: e.target.value })} maxLength={256} /></FormRow>
              <ColorField label={t("Farbe")} value={d.color} onChange={(v) => setD({ color: v })} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormRow label={t("Titel")}><Input value={d.title} onChange={(e) => setD({ title: e.target.value })} maxLength={256} /></FormRow>
              <FormRow label={t("Titel-Link (optional)")}><Input value={d.url} onChange={(e) => setD({ url: e.target.value })} placeholder="https://…" /></FormRow>
            </div>
            <FormRow label={t("Beschreibung")} hint={t("Markdown: **fett**, *kursiv*, > Zitat, ### Überschrift, Erwähnungen <@&RollenID>")}>
              <Textarea value={d.description} onChange={(e) => setD({ description: e.target.value })} rows={8} maxLength={4000} />
            </FormRow>
          </div>
        </Panel>
        <Panel title={t("Felder")} description={`${d.fields.length}/25`} actions={<Button size="sm" variant="secondary" disabled={d.fields.length >= 25} onClick={() => setD({ fields: [...d.fields, { name: "", value: "", inline: false }] })}><Plus /> {t("Feld")}</Button>}>
          <div className="space-y-3">
            {d.fields.map((f, i) => (
              <div key={i} className="grid items-end gap-3 rounded-lg border p-3 sm:grid-cols-[1fr_2fr_auto_auto]">
                <FormRow label="Name"><Input value={f.name} onChange={(e) => setD({ fields: d.fields.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} maxLength={256} /></FormRow>
                <FormRow label={t("Wert")}><Input value={f.value} onChange={(e) => setD({ fields: d.fields.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })} maxLength={1024} /></FormRow>
                <label className="flex items-center gap-2 pb-2 text-xs text-muted-foreground"><Switch checked={f.inline} onCheckedChange={(v) => setD({ fields: d.fields.map((x, j) => (j === i ? { ...x, inline: v } : x)) })} /> {t("nebeneinander")}</label>
                <Button size="icon-sm" variant="ghost" aria-label={t("Entfernen")} onClick={() => setD({ fields: d.fields.filter((_, j) => j !== i) })}><Trash2 /></Button>
              </div>
            ))}
            {d.fields.length === 0 && <p className="text-sm text-muted-foreground">{t("Keine Felder.")}</p>}
          </div>
        </Panel>
        <Panel title={t("Bilder & Fußzeile")}>
          <div className="space-y-4">
            <ImagePicker label={t("Großes Bild")} value={d.imageAssetId} onChange={(v) => setD({ imageAssetId: v })} assets={assets} />
            <ImagePicker label={t("Vorschaubild (oben rechts)")} value={d.thumbnailAssetId} onChange={(v) => setD({ thumbnailAssetId: v })} assets={assets} />
            <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
              <FormRow label={t("Fußzeile")}><Input value={d.footer} onChange={(e) => setD({ footer: e.target.value })} maxLength={2048} /></FormRow>
              <div className="self-end"><ToggleRow label={t("Zeitstempel")} checked={d.timestamp} onChange={(v) => setD({ timestamp: v })} /></div>
            </div>
          </div>
        </Panel>
        <div className="flex flex-wrap gap-2">
          <Button disabled={pending || !it.channelId} onClick={() => submit(true)}><Send /> {it.messageId ? t("Speichern & in Discord aktualisieren") : t("Speichern & senden")}</Button>
          <Button variant="secondary" disabled={pending} onClick={() => submit(false)}>{t("Nur speichern")}</Button>
          <Button variant="ghost" onClick={onClose}>{t("Abbrechen")}</Button>
        </div>
      </div>
      <div className="2xl:sticky 2xl:top-20 2xl:self-start">
        <Panel title={t("Vorschau")}>
          <DiscordMessage>
            {d.content && <DiscordMarkdown text={d.content} />}
            <DiscordEmbed
              color={d.color} title={d.title} description={d.description} fields={d.fields} author={d.author}
              footer={[d.footer, d.timestamp ? t("Heute") : ""].filter(Boolean).join(" • ")}
              image={d.imageAssetId ? `/api/bot/assets/${d.imageAssetId}` : null} thumbnail={d.thumbnailAssetId ? `/api/bot/assets/${d.thumbnailAssetId}` : null}
            />
          </DiscordMessage>
        </Panel>
      </div>
    </div>
  );
}
