"use client";

import { useState } from "react";
import { LOCALES, t, type Locale } from "@/lib/i18n";
import { RoleDropdown } from "@/components/common/role-dropdown";
import { RefreshCw, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { FormRow, NativeSelect } from "@/components/common/form";
import { formObject, useAction } from "@/components/common/use-action";
import { Panel } from "@/components/common/page";
import { retryOutbox } from "../settings/actions";
import { saveBotLocale,
  refreshGuildCache, saveDiscordSettings, saveRoleMapping, triggerFullRoleSync,
} from "./actions";

export type Channel = { id: string; name: string; type: string; parentId: string | null };
export type DRole = { id: string; name: string; color: string };

export function DiscordQuickActions() {
  const { run, pending } = useAction();
  return (
    <div className="flex gap-2">
      <Button variant="secondary" disabled={pending} onClick={() => run(() => refreshGuildCache({}))}><RefreshCw /> {t("Kanäle & Rollen laden")}</Button>
      <Button variant="ghost" disabled={pending} onClick={() => run(() => retryOutbox({}))}>{t("Fehlgeschlagene wiederholen")}</Button>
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
          <option value="">{t("— nicht gesetzt —")}</option>
          {opts.map((c) => <option key={c.id} value={c.id}>{kind === "category" ? c.name : `# ${c.name}`}</option>)}
          {value && !opts.some((c) => c.id === value) && <option value={value}>{value} {t("(unbekannt)")}</option>}
        </NativeSelect>
      ) : (
        <Input id={name} name={name} defaultValue={value ?? ""} inputMode="numeric" placeholder={t("Kanal-ID")} />
      )}
    </FormRow>
  );
}

function RolePicker({ name, roles, value }: { name: string; roles: DRole[]; value: string[] }) {
  if (!roles.length) return <Input name={name} defaultValue={value.join(", ")} placeholder={t("Rollen-IDs, kommagetrennt")} />;
  return <RoleDropdown name={name} roles={roles} value={value} />;
}

type Settings = {
  guildId: string | null; clientId: string | null; tokenMasked: string | null; envToken: boolean;
  ticketCategoryId: string | null; ticketLogChannelId: string | null; transcriptChannelId: string | null; applicationChannelId: string | null;
  notificationChannelId: string | null; calendarChannelId: string | null; announcementChannelId: string | null; logChannelId: string | null;
  supportRoleIds: string[]; teamRoleIds: string[]; applicationPingRoleIds: string[];
  notifyTickets: boolean; notifyApplications: boolean; notifyEvents: boolean; notifyTasks: boolean; notifyAnnouncements: boolean; dmApplicants: boolean;
};

export function DiscordSettingsForm({ s, channels, roles }: { s: Settings; channels: Channel[]; roles: DRole[] }) {
  const { run, pending } = useAction();
  const toggles = [
    ["notifyTickets", t("Ticket-Ereignisse im Ticket-Log posten")], ["notifyApplications", t("Neue Bewerbungen im Bewerbungskanal posten")], ["notifyEvents", t("Termine & Erinnerungen posten")],
    ["notifyTasks", t("Aufgabenzuweisungen per DM melden")], ["notifyAnnouncements", t("Ankündigungen posten (wenn beim Erstellen gewählt)")], ["dmApplicants", t("Bewerber über Entscheidungen per DM informieren")],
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
        o.applicationPingRoleIds = fd.getAll("applicationPingRoleIds").map(String).join(",");
        run(() => saveDiscordSettings(o as never));
      }}
    >
      <Panel title={t("Kanäle")} description={channels.length ? t("Aus dem Server geladen") : t("Bot offline oder Kanäle noch nicht geladen – IDs manuell eintragen.")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <ChannelField name="ticketCategoryId" label={t("Kategorie für Ticketkanäle")} value={s.ticketCategoryId} channels={channels} kind="category" />
          <ChannelField name="ticketLogChannelId" label={t("Ticket-Log")} value={s.ticketLogChannelId} channels={channels} />
          <ChannelField name="transcriptChannelId" label="Transcripts" value={s.transcriptChannelId} channels={channels} />
          <ChannelField name="applicationChannelId" label={t("Bewerbungen")} value={s.applicationChannelId} channels={channels} />
          <ChannelField name="calendarChannelId" label={t("Termine")} value={s.calendarChannelId} channels={channels} />
          <ChannelField name="announcementChannelId" label={t("Ankündigungen")} value={s.announcementChannelId} channels={channels} />
          <ChannelField name="notificationChannelId" label={t("Team-Benachrichtigungen")} value={s.notificationChannelId} channels={channels} />
          <ChannelField name="logChannelId" label={t("Bot-Log")} value={s.logChannelId} channels={channels} />
        </div>
      </Panel>
      <Panel title={t("Rollen")}>
        <div className="grid gap-4 lg:grid-cols-2">
          <FormRow label={t("Support-Rollen (sehen alle Ticketkanäle)")}><RolePicker name="supportRoleIds" roles={roles} value={s.supportRoleIds} /></FormRow>
          <FormRow label={t("Team-Rollen (dürfen Team-Befehle nutzen)")}><RolePicker name="teamRoleIds" roles={roles} value={s.teamRoleIds} /></FormRow>
          <FormRow label={t("Ping-Rollen bei neuen Bewerbungen")} hint={t("Werden im Bewerbungskanal erwähnt, sobald eine Bewerbung eingeht.")}><RolePicker name="applicationPingRoleIds" roles={roles} value={s.applicationPingRoleIds} /></FormRow>
        </div>
      </Panel>
      <Panel title={t("Benachrichtigungen")}>
        <div className="grid gap-2 sm:grid-cols-2">
          {toggles.map(([k, l]) => (
            <label key={k} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm">{l}<Switch name={k} defaultChecked={s[k]} /></label>
          ))}
        </div>
      </Panel>
      <Button type="submit" disabled={pending}>{t("Einstellungen speichern")}</Button>
    </form>
  );
}

/** Sprache der Texte, die der Bot in Discord schreibt – unabhängig von der Sprache des Dashboards. */
export function BotLanguageForm({ value }: { value: Locale }) {
  const { run, pending } = useAction();
  return (
    <Panel title={t("Bot-Sprache")} description={t("In dieser Sprache schreibt der Bot in Discord. Selbst geschriebene Texte ändern sich nicht. Die Sprache des Dashboards wählst du oben rechts.")}>
      <NativeSelect value={value} disabled={pending} aria-label={t("Bot-Sprache")} className="max-w-60" onChange={(e) => run(() => saveBotLocale({ locale: e.target.value as Locale }))}>
        {LOCALES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
      </NativeSelect>
    </Panel>
  );
}

export function RoleMapping({ roles, discordRoles, enabled }: { roles: { id: string; name: string; color: string; discordRoleId: string | null; members: number }[]; discordRoles: DRole[]; enabled: boolean }) {
  const { run, pending } = useAction();
  const [sync, setSync] = useState(enabled);
  const [map, setMap] = useState(() => Object.fromEntries(roles.map((r) => [r.id, r.discordRoleId ?? ""])));
  return (
    <Panel
      title={t("Rollen-Zuordnung")} description={t("Dashboard-Rolle → Discord-Rolle. Bei aktiver Synchronisation vergibt bzw. entzieht der Bot die Discord-Rolle bei Rollenwechseln.")}
      actions={<label className="flex items-center gap-2 text-sm">{t("Synchronisation")} <Switch checked={sync} onCheckedChange={setSync} /></label>}
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2 pr-3 font-medium">{t("Dashboard-Rolle")}</th><th className="px-3 py-2 font-medium">{t("Mitglieder")}</th><th className="py-2 pl-3 font-medium">{t("Discord-Rolle")}</th></tr></thead>
          <tbody>
            {roles.map((r) => (
              <tr key={r.id} className="border-b border-border/60 last:border-0">
                <td className="py-2 pr-3"><span className="inline-flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: r.color }} />{r.name}</span></td>
                <td className="nx-num px-3 py-2 text-muted-foreground"><Users className="mr-1 inline size-3" />{r.members}</td>
                <td className="py-2 pl-3">
                  {discordRoles.length ? (
                    <NativeSelect value={map[r.id]} onChange={(e) => setMap((m) => ({ ...m, [r.id]: e.target.value }))}>
                      <option value="">{t("— keine —")}</option>
                      {discordRoles.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </NativeSelect>
                  ) : (
                    <Input value={map[r.id]} onChange={(e) => setMap((m) => ({ ...m, [r.id]: e.target.value.replace(/\D/g, "") }))} placeholder={t("Rollen-ID")} inputMode="numeric" />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button disabled={pending} onClick={() => run(() => saveRoleMapping({ roleSyncEnabled: sync, mapping: Object.entries(map).map(([roleId, discordRoleId]) => ({ roleId, discordRoleId: discordRoleId || undefined })) }))}>{t("Speichern")}</Button>
        <Button variant="secondary" disabled={pending || !enabled} onClick={() => run(() => triggerFullRoleSync({}))}><RefreshCw /> {t("Alle Mitglieder jetzt synchronisieren")}</Button>
      </div>
    </Panel>
  );
}
