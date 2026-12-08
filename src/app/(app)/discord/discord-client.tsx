"use client";

import { useState } from "react";
import { Pencil, Plus, RefreshCw, Send, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmButton, FormDialog, FormRow, NativeSelect } from "@/components/common/form";
import { formObject, useAction } from "@/components/common/use-action";
import { Panel, Pill } from "@/components/common/page";
import { retryOutbox } from "../settings/actions";
import {
  deleteTicketCategory, refreshGuildCache, removeBotToken, saveDiscordSettings, savePanel, saveRoleMapping, saveTicketCategory, triggerFullRoleSync,
} from "./actions";

export type Channel = { id: string; name: string; type: string; parentId: string | null };
export type DRole = { id: string; name: string; color: string };

export function DiscordQuickActions() {
  const { run, pending } = useAction();
  return (
    <div className="flex gap-2">
      <Button variant="secondary" disabled={pending} onClick={() => run(() => refreshGuildCache({}))}><RefreshCw /> Kanäle & Rollen laden</Button>
      <Button variant="ghost" disabled={pending} onClick={() => run(() => retryOutbox({}))}>Fehlgeschlagene wiederholen</Button>
    </div>
  );
}

/** Auswahl aus dem Kanal-Cache des Bots; ohne Cache freie Eingabe der ID. */
function ChannelField({ name, label, value, channels, kind = "text" }: { name: string; label: string; value: string | null; channels: Channel[]; kind?: "text" | "category" }) {
  const opts = channels.filter((c) => (kind === "category" ? c.type === "category" : c.type === "text" || c.type === "announcement"));
  return (
    <FormRow label={label} htmlFor={name}>
      {opts.length ? (
        <NativeSelect id={name} name={name} defaultValue={value ?? ""}>
          <option value="">— nicht gesetzt —</option>
          {opts.map((c) => <option key={c.id} value={c.id}>{kind === "category" ? c.name : `# ${c.name}`}</option>)}
          {value && !opts.some((c) => c.id === value) && <option value={value}>{value} (unbekannt)</option>}
        </NativeSelect>
      ) : (
        <Input id={name} name={name} defaultValue={value ?? ""} inputMode="numeric" placeholder="Kanal-ID" />
      )}
    </FormRow>
  );
}

function RolePicker({ name, roles, value }: { name: string; roles: DRole[]; value: string[] }) {
  if (!roles.length) return <Input name={name} defaultValue={value.join(", ")} placeholder="Rollen-IDs, kommagetrennt" />;
  return (
    <div className="grid max-h-44 gap-1 overflow-y-auto rounded-lg border p-2 sm:grid-cols-2">
      {roles.map((r) => (
        <label key={r.id} className="flex items-center gap-2 text-sm">
          <input type="checkbox" name={name} value={r.id} defaultChecked={value.includes(r.id)} className="accent-[#4f8cff]" />
          <span className="size-2 rounded-full" style={{ background: r.color }} /> {r.name}
        </label>
      ))}
    </div>
  );
}

type Settings = {
  guildId: string | null; clientId: string | null; tokenMasked: string | null; envToken: boolean;
  ticketCategoryId: string | null; ticketLogChannelId: string | null; transcriptChannelId: string | null; applicationChannelId: string | null;
  notificationChannelId: string | null; calendarChannelId: string | null; announcementChannelId: string | null; logChannelId: string | null;
  supportRoleIds: string[]; teamRoleIds: string[];
  notifyTickets: boolean; notifyApplications: boolean; notifyEvents: boolean; notifyTasks: boolean; notifyAnnouncements: boolean; dmApplicants: boolean;
};

export function DiscordSettingsForm({ s, channels, roles }: { s: Settings; channels: Channel[]; roles: DRole[] }) {
  const { run, pending } = useAction();
  const toggles = [
    ["notifyTickets", "Ticket-Ereignisse im Ticket-Log posten"], ["notifyApplications", "Neue Bewerbungen im Bewerbungskanal posten"], ["notifyEvents", "Termine & Erinnerungen posten"],
    ["notifyTasks", "Aufgabenzuweisungen per DM melden"], ["notifyAnnouncements", "Ankündigungen posten (wenn beim Erstellen gewählt)"], ["dmApplicants", "Bewerber über Entscheidungen per DM informieren"],
  ] as const;
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        const o = formObject(fd) as Record<string, unknown>;
        for (const [k] of toggles) o[k] = fd.get(k) === "on" ? "true" : "";
        o.supportRoleIds = fd.getAll("supportRoleIds").map(String).join(",");
        o.teamRoleIds = fd.getAll("teamRoleIds").map(String).join(",");
        run(() => saveDiscordSettings(o as never), { onSuccess: () => { const t = form.querySelector<HTMLInputElement>("#botToken"); if (t) t.value = ""; } });
      }}
    >
      <Panel title="Verbindung">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormRow label="Server-ID (Guild)" htmlFor="guildId"><Input id="guildId" name="guildId" defaultValue={s.guildId ?? ""} inputMode="numeric" /></FormRow>
          <FormRow label="Application-/Client-ID" htmlFor="clientId"><Input id="clientId" name="clientId" defaultValue={s.clientId ?? ""} inputMode="numeric" /></FormRow>
          <FormRow
            label="Bot-Token" htmlFor="botToken" className="sm:col-span-2"
            hint={s.tokenMasked ? `Gespeichert: ${s.tokenMasked} – leer lassen, um ihn zu behalten. Wird AES-256-GCM-verschlüsselt gespeichert und nie angezeigt.` : s.envToken ? "Aktuell wird DISCORD_BOT_TOKEN aus der Umgebung verwendet." : "Noch kein Token hinterlegt."}
          >
            <div className="flex gap-2">
              <Input id="botToken" name="botToken" type="password" autoComplete="off" placeholder={s.tokenMasked ?? "Token einfügen"} />
              {s.tokenMasked && <ConfirmButton title="Gespeicherten Token entfernen?" variant="ghost" size="default" pending={pending} onConfirm={() => run(() => removeBotToken({}))}><Trash2 /></ConfirmButton>}
            </div>
          </FormRow>
        </div>
      </Panel>
      <Panel title="Kanäle" description={channels.length ? "Aus dem Server geladen" : "Bot offline oder Kanäle noch nicht geladen – IDs manuell eintragen."}>
        <div className="grid gap-4 sm:grid-cols-2">
          <ChannelField name="ticketCategoryId" label="Kategorie für Ticketkanäle" value={s.ticketCategoryId} channels={channels} kind="category" />
          <ChannelField name="ticketLogChannelId" label="Ticket-Log" value={s.ticketLogChannelId} channels={channels} />
          <ChannelField name="transcriptChannelId" label="Transcripts" value={s.transcriptChannelId} channels={channels} />
          <ChannelField name="applicationChannelId" label="Bewerbungen" value={s.applicationChannelId} channels={channels} />
          <ChannelField name="calendarChannelId" label="Termine" value={s.calendarChannelId} channels={channels} />
          <ChannelField name="announcementChannelId" label="Ankündigungen" value={s.announcementChannelId} channels={channels} />
          <ChannelField name="notificationChannelId" label="Team-Benachrichtigungen" value={s.notificationChannelId} channels={channels} />
          <ChannelField name="logChannelId" label="Bot-Log" value={s.logChannelId} channels={channels} />
        </div>
      </Panel>
      <Panel title="Rollen">
        <div className="grid gap-4 lg:grid-cols-2">
          <FormRow label="Support-Rollen (sehen alle Ticketkanäle)"><RolePicker name="supportRoleIds" roles={roles} value={s.supportRoleIds} /></FormRow>
          <FormRow label="Team-Rollen (dürfen Team-Befehle nutzen)"><RolePicker name="teamRoleIds" roles={roles} value={s.teamRoleIds} /></FormRow>
        </div>
      </Panel>
      <Panel title="Benachrichtigungen">
        <div className="grid gap-2 sm:grid-cols-2">
          {toggles.map(([k, l]) => (
            <label key={k} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm">{l}<Switch name={k} defaultChecked={s[k]} /></label>
          ))}
        </div>
      </Panel>
      <Button type="submit" disabled={pending}>Einstellungen speichern</Button>
    </form>
  );
}

type Cat = { id: string; key: string; label: string; description: string | null; emoji: string | null; discordCategoryId: string | null; supportRoleIds: string[]; active: boolean; count: number };

export function PanelEditor({ panel, categories, channels, roles, published }: {
  panel: { panelChannelId: string | null; panelTitle: string; panelDescription: string; panelColor: string };
  categories: Cat[]; channels: Channel[]; roles: DRole[]; published: boolean;
}) {
  const { run, pending } = useAction();
  const [edit, setEdit] = useState<Cat | "new" | null>(null);
  const [title, setTitle] = useState(panel.panelTitle);
  const [desc, setDesc] = useState(panel.panelDescription);
  const [color, setColor] = useState(panel.panelColor);
  const cur = edit && edit !== "new" ? edit : null;
  const submit = (publish: boolean, form: HTMLFormElement) =>
    run(() => savePanel({ panelChannelId: String(new FormData(form).get("panelChannelId") ?? "") || undefined, panelTitle: title, panelDescription: desc, panelColor: color, publish }));

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
      <div className="space-y-5">
        <Panel title="Panel-Nachricht" description={published ? "Bereits veröffentlicht – erneutes Veröffentlichen aktualisiert die bestehende Nachricht." : "Noch nicht in Discord veröffentlicht."}>
          <form id="panel-form" className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(false, e.currentTarget); }}>
            <ChannelField name="panelChannelId" label="Kanal" value={panel.panelChannelId} channels={channels} />
            <FormRow label="Titel" htmlFor="pt"><Input id="pt" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} /></FormRow>
            <FormRow label="Beschreibung" htmlFor="pd"><Textarea id="pd" value={desc} onChange={(e) => setDesc(e.target.value)} rows={4} maxLength={2000} /></FormRow>
            <FormRow label="Farbe" htmlFor="pc"><Input id="pc" type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-9 w-24 p-1" /></FormRow>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="secondary" disabled={pending}>Speichern</Button>
              <Button type="button" disabled={pending} onClick={(e) => submit(true, e.currentTarget.form!)}><Send /> In Discord veröffentlichen</Button>
            </div>
          </form>
        </Panel>
        <Panel title="Kategorien" description="Optionen im Auswahlmenü des Panels (max. 25)" actions={<Button size="sm" variant="secondary" onClick={() => setEdit("new")}><Plus /> Kategorie</Button>}>
          <ul className="divide-y">
            {categories.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-medium">{c.emoji} {c.label} {!c.active && <Pill>inaktiv</Pill>}</div>
                  <div className="truncate text-xs text-muted-foreground">{c.description ?? c.key} · {c.count} Tickets{c.supportRoleIds.length ? ` · ${c.supportRoleIds.length} Zusatzrollen` : ""}</div>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button size="icon-sm" variant="ghost" aria-label="Bearbeiten" onClick={() => setEdit(c)}><Pencil /></Button>
                  {c.count === 0 && <ConfirmButton title={`Kategorie „${c.label}“ löschen?`} variant="ghost" size="icon-sm" pending={pending} onConfirm={() => run(() => deleteTicketCategory({ id: c.id }))}><Trash2 /></ConfirmButton>}
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel title="Vorschau">
        <div className="rounded-lg bg-[#313338] p-4 text-[#dbdee1]">
          <div className="flex gap-3">
            <div className="w-1 shrink-0 rounded-full" style={{ background: color }} />
            <div className="min-w-0">
              <div className="font-semibold text-white">{title || "Titel"}</div>
              <div className="mt-1 whitespace-pre-wrap text-sm">{desc}</div>
            </div>
          </div>
          <div className="mt-3 rounded-md border border-black/30 bg-[#1e1f22] px-3 py-2 text-sm text-[#949ba4]">Kategorie auswählen …</div>
          <div className="mt-2 space-y-1">
            {categories.filter((c) => c.active).slice(0, 6).map((c) => (
              <div key={c.id} className="rounded px-2 py-1 text-sm hover:bg-white/5">{c.emoji} {c.label}<div className="text-xs text-[#949ba4]">{c.description}</div></div>
            ))}
          </div>
        </div>
      </Panel>

      <FormDialog
        key={cur?.id ?? "new"} open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={cur ? "Kategorie bearbeiten" : "Neue Kategorie"} pending={pending}
        onSubmit={(fd) => {
          const o = formObject(fd) as Record<string, unknown>;
          o.active = fd.get("active") === "on" ? "true" : "";
          o.supportRoleIds = fd.getAll("supportRoleIds").map(String).join(",");
          run(() => saveTicketCategory({ ...o, id: cur?.id } as never), { onSuccess: () => setEdit(null) });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-[80px_1fr_1fr]">
          <FormRow label="Emoji" htmlFor="emoji"><Input id="emoji" name="emoji" defaultValue={cur?.emoji ?? ""} maxLength={8} /></FormRow>
          <FormRow label="Bezeichnung" htmlFor="label"><Input id="label" name="label" defaultValue={cur?.label} required maxLength={80} /></FormRow>
          <FormRow label="Schlüssel" htmlFor="key"><Input id="key" name="key" defaultValue={cur?.key} required pattern="[a-z0-9-]{2,32}" /></FormRow>
        </div>
        <FormRow label="Beschreibung (max. 100 Zeichen)" htmlFor="description"><Input id="description" name="description" defaultValue={cur?.description ?? ""} maxLength={100} /></FormRow>
        <ChannelField name="discordCategoryId" label="Eigene Discord-Kategorie (optional)" value={cur?.discordCategoryId ?? null} channels={channels} kind="category" />
        <FormRow label="Zusätzliche Rollen mit Zugriff"><RolePicker name="supportRoleIds" roles={roles} value={cur?.supportRoleIds ?? []} /></FormRow>
        <label className="flex items-center gap-3 text-sm"><Switch name="active" defaultChecked={cur?.active ?? true} /> Im Panel anzeigen</label>
      </FormDialog>
    </div>
  );
}

export function RoleMapping({ roles, discordRoles, enabled }: { roles: { id: string; name: string; color: string; discordRoleId: string | null; members: number }[]; discordRoles: DRole[]; enabled: boolean }) {
  const { run, pending } = useAction();
  const [sync, setSync] = useState(enabled);
  const [map, setMap] = useState(() => Object.fromEntries(roles.map((r) => [r.id, r.discordRoleId ?? ""])));
  return (
    <Panel
      title="Rollen-Zuordnung" description="Dashboard-Rolle → Discord-Rolle. Bei aktiver Synchronisation vergibt bzw. entzieht der Bot die Discord-Rolle bei Rollenwechseln."
      actions={<label className="flex items-center gap-2 text-sm">Synchronisation <Switch checked={sync} onCheckedChange={setSync} /></label>}
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2 pr-3 font-medium">Dashboard-Rolle</th><th className="px-3 py-2 font-medium">Mitglieder</th><th className="py-2 pl-3 font-medium">Discord-Rolle</th></tr></thead>
          <tbody>
            {roles.map((r) => (
              <tr key={r.id} className="border-b border-border/60 last:border-0">
                <td className="py-2 pr-3"><span className="inline-flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: r.color }} />{r.name}</span></td>
                <td className="nx-num px-3 py-2 text-muted-foreground"><Users className="mr-1 inline size-3" />{r.members}</td>
                <td className="py-2 pl-3">
                  {discordRoles.length ? (
                    <NativeSelect value={map[r.id]} onChange={(e) => setMap((m) => ({ ...m, [r.id]: e.target.value }))}>
                      <option value="">— keine —</option>
                      {discordRoles.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </NativeSelect>
                  ) : (
                    <Input value={map[r.id]} onChange={(e) => setMap((m) => ({ ...m, [r.id]: e.target.value.replace(/\D/g, "") }))} placeholder="Rollen-ID" inputMode="numeric" />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button disabled={pending} onClick={() => run(() => saveRoleMapping({ roleSyncEnabled: sync, mapping: Object.entries(map).map(([roleId, discordRoleId]) => ({ roleId, discordRoleId: discordRoleId || undefined })) }))}>Speichern</Button>
        <Button variant="secondary" disabled={pending || !enabled} onClick={() => run(() => triggerFullRoleSync({}))}><RefreshCw /> Alle Mitglieder jetzt synchronisieren</Button>
      </div>
    </Panel>
  );
}
