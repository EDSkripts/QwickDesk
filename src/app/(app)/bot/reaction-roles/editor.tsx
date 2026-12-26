"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
import { Pencil, Plus, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmButton, FormRow, NativeSelect } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { EmptyState, Panel, Pill } from "@/components/common/page";
import { ChannelSelect, ColorField, RoleSelect, ToggleRow, type Channel, type DRole } from "../ui";
import { DiscordEmbed, DiscordMessage } from "../preview";
import { deleteReactionPanel, publishReactionPanel, saveReactionPanel } from "./actions";

type Entry = { roleId: string; label: string; emoji: string; description: string };
type RRPanel = { id?: string; name: string; channelId: string | null; messageId?: string | null; mode: "BUTTONS" | "SELECT" | "REACTIONS"; exclusive: boolean; title: string; description: string; color: string; entries: Entry[] };

const MODE_LABEL = { BUTTONS: "Buttons", get SELECT() { return t("Auswahlmenü"); }, get REACTIONS() { return t("Emoji-Reaktionen"); } } as const;
const EMPTY: RRPanel = { name: "", channelId: null, mode: "BUTTONS", exclusive: false, get title() { return t("🎭 Wähle deine Rollen"); }, get description() { return t("Klicke auf einen Button, um dir die Rolle zu geben oder wieder zu entfernen."); }, color: "#3f90ff", entries: [] };

export function ReactionRolesEditor({ panels, channels, roles }: { panels: RRPanel[]; channels: Channel[]; roles: DRole[] }) {
  const { run, pending } = useAction();
  const [edit, setEdit] = useState<RRPanel | null>(null);
  const roleName = (id: string) => roles.find((r) => r.id === id)?.name ?? id;

  if (edit) return <PanelForm initial={edit} channels={channels} roles={roles} onClose={() => setEdit(null)} />;

  return (
    <Panel title={t("Rollen-Panels")} description={t("Nachrichten, über die sich Mitglieder Rollen selbst geben und wieder entfernen.")} actions={<Button size="sm" onClick={() => setEdit(EMPTY)}><Plus /> {t("Neues Panel")}</Button>}>
      {panels.length === 0 ? (
        <EmptyState title={t("Noch keine Panels")} description={t("Lege ein Panel an, z. B. für Benachrichtigungs-Rollen, Spiele oder Pronomen.")} />
      ) : (
        <ul className="divide-y">
          {panels.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {p.name} <Pill>{MODE_LABEL[p.mode]}</Pill> {p.exclusive && <Pill>{t("nur eine Rolle")}</Pill>}
                  <Pill tone={p.messageId ? "success" : "warning"}>{p.messageId ? t("veröffentlicht") : t("nicht veröffentlicht")}</Pill>
                </div>
                <div className="truncate text-xs text-muted-foreground">{p.entries.map((e) => `${e.emoji} ${roleName(e.roleId)}`).join(" · ")}</div>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button size="sm" variant="secondary" disabled={pending || !p.channelId} onClick={() => run(() => publishReactionPanel({ id: p.id! }))}><Send /> {p.messageId ? t("Aktualisieren") : t("Veröffentlichen")}</Button>
                <Button size="icon-sm" variant="ghost" aria-label={t("Bearbeiten")} onClick={() => setEdit(p)}><Pencil /></Button>
                <ConfirmButton title={t("Panel „{0}“ löschen?", p.name)} description={t("Die Nachricht in Discord wird ebenfalls gelöscht. Vergebene Rollen bleiben erhalten.")} variant="ghost" size="icon-sm" pending={pending} onConfirm={() => run(() => deleteReactionPanel({ id: p.id! }))}><Trash2 /></ConfirmButton>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function PanelForm({ initial, channels, roles, onClose }: { initial: RRPanel; channels: Channel[]; roles: DRole[]; onClose: () => void }) {
  const { run, pending } = useAction();
  const [p, setP] = useState<RRPanel>(initial);
  const set = (patch: Partial<RRPanel>) => setP((c) => ({ ...c, ...patch }));
  const setEntry = (i: number, patch: Partial<Entry>) => set({ entries: p.entries.map((e, j) => (j === i ? { ...e, ...patch } : e)) });
  const roleName = (id: string) => roles.find((r) => r.id === id)?.name ?? t("Rolle");

  return (
    <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_440px]">
      <div className="space-y-5">
        <Panel title={initial.id ? t("Panel bearbeiten") : t("Neues Panel")}>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormRow label={t("Interner Name")}><Input value={p.name} onChange={(e) => set({ name: e.target.value })} maxLength={60} placeholder="z. B. Benachrichtigungen" /></FormRow>
              <FormRow label={t("Kanal")}><ChannelSelect value={p.channelId} onChange={(v) => set({ channelId: v })} channels={channels} /></FormRow>
              <FormRow label={t("Art")}>
                <NativeSelect value={p.mode} onChange={(e) => set({ mode: e.target.value as RRPanel["mode"] })}>
                  <option value="BUTTONS">{t("Buttons (empfohlen)")}</option>
                  <option value="SELECT">{t("Auswahlmenü")}</option>
                  <option value="REACTIONS">{t("Emoji-Reaktionen")}</option>
                </NativeSelect>
              </FormRow>
              <ToggleRow label={t("Nur eine Rolle gleichzeitig")} hint={t("Beim Wählen einer Rolle werden die anderen aus diesem Panel entfernt")} checked={p.exclusive} onChange={(v) => set({ exclusive: v })} />
            </div>
            <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
              <FormRow label={t("Titel")}><Input value={p.title} onChange={(e) => set({ title: e.target.value })} maxLength={200} /></FormRow>
              <ColorField label={t("Farbe")} value={p.color} onChange={(v) => set({ color: v })} />
            </div>
            <FormRow label={t("Beschreibung")}><Textarea value={p.description} onChange={(e) => set({ description: e.target.value })} rows={3} maxLength={2000} /></FormRow>
          </div>
        </Panel>

        <Panel title={t("Rollen")} description={t("{0}/25 · die Bot-Rolle muss über diesen Rollen stehen", p.entries.length)} actions={<Button size="sm" variant="secondary" disabled={p.entries.length >= 25} onClick={() => set({ entries: [...p.entries, { roleId: "", label: "", emoji: "", description: "" }] })}><Plus /> {t("Rolle")}</Button>}>
          <div className="space-y-3">
            {p.entries.map((e, i) => (
              <div key={i} className="grid items-end gap-3 rounded-lg border p-3 sm:grid-cols-[80px_1fr_1fr_auto]">
                <FormRow label="Emoji"><Input value={e.emoji} onChange={(ev) => setEntry(i, { emoji: ev.target.value })} maxLength={60} placeholder="🔔" /></FormRow>
                <FormRow label={t("Rolle")}><RoleSelect value={e.roleId || null} onChange={(v) => setEntry(i, { roleId: v ?? "", label: e.label || roles.find((r) => r.id === v)?.name || "" })} roles={roles} none={t("— Rolle wählen —")} /></FormRow>
                <FormRow label={t("Beschriftung")}><Input value={e.label} onChange={(ev) => setEntry(i, { label: ev.target.value })} maxLength={80} /></FormRow>
                <Button size="icon-sm" variant="ghost" aria-label={t("Entfernen")} onClick={() => set({ entries: p.entries.filter((_, j) => j !== i) })}><Trash2 /></Button>
                {p.mode === "SELECT" && <FormRow label={t("Beschreibung im Menü (optional)")} className="sm:col-span-4"><Input value={e.description} onChange={(ev) => setEntry(i, { description: ev.target.value })} maxLength={100} /></FormRow>}
              </div>
            ))}
            {p.entries.length === 0 && <p className="py-3 text-center text-sm text-muted-foreground">{t("Noch keine Rollen hinzugefügt.")}</p>}
          </div>
        </Panel>

        <div className="flex gap-2">
          <Button disabled={pending} onClick={() => run(() => saveReactionPanel({ ...p, id: initial.id }), { onSuccess: onClose })}>{t("Speichern")}</Button>
          <Button variant="ghost" onClick={onClose}>{t("Abbrechen")}</Button>
        </div>
      </div>

      <div className="2xl:sticky 2xl:top-20 2xl:self-start">
        <Panel title={t("Vorschau")}>
          <DiscordMessage>
            <DiscordEmbed color={p.color} title={p.title} description={p.description} />
            {p.mode === "BUTTONS" && (
              <div className="flex flex-wrap gap-2">
                {p.entries.map((e, i) => <span key={i} className="rounded bg-[#4e5058] px-3 py-1.5 text-sm text-white">{e.emoji} {e.label || roleName(e.roleId)}</span>)}
              </div>
            )}
            {p.mode === "SELECT" && <div className="rounded bg-[#1e1f22] px-3 py-2 text-sm text-[#949ba4]">{t("Rollen auswählen … ▾")}</div>}
            {p.mode === "REACTIONS" && (
              <div className="flex flex-wrap gap-1">
                {p.entries.map((e, i) => <span key={i} className="rounded-md border border-[#5865f2]/40 bg-[#5865f2]/15 px-2 py-0.5 text-sm">{e.emoji} 1</span>)}
              </div>
            )}
          </DiscordMessage>
        </Panel>
      </div>
    </div>
  );
}
