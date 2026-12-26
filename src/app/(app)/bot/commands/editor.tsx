"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmButton, FormRow } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { EmptyState, Panel, Pill } from "@/components/common/page";
import { fillTemplate } from "@/lib/bot/modules";
import { COMMAND_VARS } from "@/lib/bot/reserved-commands";
import { ColorField, RoleMulti, TemplateField, ToggleRow, type DRole } from "../ui";
import { DiscordEmbed, DiscordMarkdown, DiscordMessage } from "../preview";
import { deleteCustomCommand, saveCustomCommand } from "./actions";

type Cmd = { id?: string; name: string; description: string; response: string; embed: boolean; embedTitle: string | null; color: string; ephemeral: boolean; allowedRoleIds: string[]; enabled: boolean; uses?: number };
const EMPTY: Cmd = { name: "", description: "", response: "", embed: false, embedTitle: null, color: "#3f90ff", ephemeral: false, allowedRoleIds: [], enabled: true };

export function CommandsEditor({ commands, roles, serverName }: { commands: Cmd[]; roles: DRole[]; serverName: string }) {
  const { run, pending } = useAction();
  const [edit, setEdit] = useState<Cmd | null>(null);
  if (edit) return <CommandForm initial={edit} roles={roles} serverName={serverName} onClose={() => setEdit(null)} />;
  return (
    <Panel title={t("Befehle")} description={t("{0}/50 · eingebaute Befehle wie /ticket bleiben unverändert", commands.length)} actions={<Button size="sm" onClick={() => setEdit(EMPTY)}><Plus /> {t("Neuer Befehl")}</Button>}>
      {commands.length === 0 ? <EmptyState title={t("Noch keine eigenen Befehle")} description={t("z. B. /regeln, /download oder /support mit fester Antwort.")} /> : (
        <ul className="divide-y">
          {commands.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  <code className="rounded bg-muted px-1.5 py-0.5">/{c.name}</code>
                  {!c.enabled && <Pill>{t("deaktiviert")}</Pill>} {c.embed && <Pill>Embed</Pill>} {c.ephemeral && <Pill>{t("nur für Aufrufer sichtbar")}</Pill>}
                  {c.allowedRoleIds.length > 0 && <Pill>{c.allowedRoleIds.length} {t("Rollen")}</Pill>}
                </div>
                <div className="truncate text-xs text-muted-foreground">{c.description} · {c.uses ?? 0}{t("× genutzt")}</div>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button size="icon-sm" variant="ghost" aria-label={t("Bearbeiten")} onClick={() => setEdit(c)}><Pencil /></Button>
                <ConfirmButton title={t("/{0} löschen?", c.name)} variant="ghost" size="icon-sm" pending={pending} onConfirm={() => run(() => deleteCustomCommand({ id: c.id! }))}><Trash2 /></ConfirmButton>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function CommandForm({ initial, roles, serverName, onClose }: { initial: Cmd; roles: DRole[]; serverName: string; onClose: () => void }) {
  const { run, pending } = useAction();
  const [c, setC] = useState<Cmd>(initial);
  const set = (p: Partial<Cmd>) => setC((x) => ({ ...x, ...p }));
  const vars = { user: t("@Mitglied"), username: t("Mitglied"), server: serverName, channel: "#allgemein", memberCount: 1234 };
  const text = fillTemplate(c.response, vars);
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
      <div className="space-y-5">
        <Panel title={initial.id ? `/${initial.name} bearbeiten` : t("Neuer Befehl")}>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
              <FormRow label="Name" hint="ohne /, z. B. regeln"><Input value={c.name} onChange={(e) => set({ name: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "") })} maxLength={32} /></FormRow>
              <FormRow label={t("Beschreibung (in Discord sichtbar)")}><Input value={c.description} onChange={(e) => set({ description: e.target.value })} maxLength={100} /></FormRow>
            </div>
            <TemplateField label={t("Antwort")} value={c.response} onChange={(v) => set({ response: v })} vars={COMMAND_VARS} rows={6} max={c.embed ? 4000 : 2000} />
            <ToggleRow label={t("Als Embed antworten")} checked={c.embed} onChange={(v) => set({ embed: v })} />
            {c.embed && (
              <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
                <FormRow label={t("Embed-Titel")}><Input value={c.embedTitle ?? ""} onChange={(e) => set({ embedTitle: e.target.value || null })} maxLength={256} /></FormRow>
                <ColorField label={t("Farbe")} value={c.color} onChange={(v) => set({ color: v })} />
              </div>
            )}
            <ToggleRow label={t("Nur für den Aufrufer sichtbar")} checked={c.ephemeral} onChange={(v) => set({ ephemeral: v })} />
            <FormRow label={t("Nur für diese Rollen (leer = alle)")}><RoleMulti value={c.allowedRoleIds} onChange={(v) => set({ allowedRoleIds: v })} roles={roles} /></FormRow>
            <ToggleRow label={t("Befehl aktiv")} checked={c.enabled} onChange={(v) => set({ enabled: v })} />
          </div>
        </Panel>
        <div className="flex gap-2">
          <Button disabled={pending} onClick={() => run(() => saveCustomCommand({ ...c, id: initial.id }), { onSuccess: onClose })}>{t("Speichern")}</Button>
          <Button variant="ghost" onClick={onClose}>{t("Abbrechen")}</Button>
        </div>
      </div>
      <div className="xl:sticky xl:top-20 xl:self-start">
        <Panel title={t("Vorschau")}>
          <div className="mb-2 text-xs text-muted-foreground">{t("Mitglied hat")} <code>/{c.name || "befehl"}</code> {t("verwendet")}</div>
          <DiscordMessage>{c.embed ? <DiscordEmbed color={c.color} title={c.embedTitle ?? undefined} description={text} /> : <DiscordMarkdown text={text} />}</DiscordMessage>
          {c.ephemeral && <div className="mt-2 text-xs text-muted-foreground">{t("👁 Nur du kannst diese Nachricht sehen")}</div>}
        </Panel>
      </div>
    </div>
  );
}
