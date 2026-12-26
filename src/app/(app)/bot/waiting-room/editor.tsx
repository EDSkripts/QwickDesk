"use client";

import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { t } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { FormRow } from "@/components/common/form";
import { Panel, Pill, StatCard } from "@/components/common/page";
import { fmtRelative } from "@/lib/format";
import type { ModuleConfig } from "@/lib/bot/modules";
import { WAITING_HOURS_MODES, type WaitingHoursMode } from "@/lib/bot/waiting-hours";
import type { SupportDay } from "@/lib/support-hours";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { HoursStatus, WeekHoursEditor } from "../hours-editor";
import {
  AssetDeleteButton, AssetUpload, AudioIcon, ChannelMulti, ChannelSelect, NumberField, RoleSelect, SaveBar, TemplateField, ToggleRow, useModuleConfig,
  type Asset, type Channel, type DRole,
} from "../ui";

type Cfg = ModuleConfig<"waitingRoom">;
type Waiting = { id: string; userTag: string; joinedAt: string };
type Recent = { id: string; userTag: string; joinedAt: string; handledByTag: string | null; waitMin: number | null; left: boolean };

export function WaitingRoomEditor({ initial, channels, roles, audio, waiting, stats, recent, ticketHours }: {
  initial: Cfg; channels: Channel[]; roles: DRole[]; audio: Asset[]; waiting: Waiting[]; ticketHours: SupportDay[] | null;
  stats: { sessions: number; handled: number; left: number; avgWaitMin: number | null }; recent: Recent[];
}) {
  const { cfg, set, save, pending, dirty, publish, publishing, publishHint } = useModuleConfig<Cfg>("waitingRoom", initial);

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label={t("Wartet gerade")} value={waiting.length} />
        <StatCard label={t("Anfragen (7 Tage)")} value={stats.sessions} />
        <StatCard label={t("Übernommen")} value={stats.handled} hint={stats.left ? t("{0} vorher gegangen", stats.left) : undefined} />
        <StatCard label={t("Ø Wartezeit")} value={stats.avgWaitMin === null ? "—" : `${stats.avgWaitMin} Min.`} />
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title={t("Ablauf")} description={t("Betritt jemand den Warteraum, spielt der Bot Musik und benachrichtigt das Team. Per Klick auf „Übernehmen“ wird das Mitglied in einen Support-Raum verschoben.")}>
          <div className="space-y-4">
            <FormRow label={t("Warteraum (Sprachkanal)")}><ChannelSelect value={cfg.voiceChannelId} onChange={(v) => set({ voiceChannelId: v })} channels={channels} kind="voice" /></FormRow>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormRow label={t("Team-Benachrichtigung in")}><ChannelSelect value={cfg.notifyChannelId} onChange={(v) => set({ notifyChannelId: v })} channels={channels} /></FormRow>
              <FormRow label={t("Rolle anpingen")}><RoleSelect value={cfg.notifyRoleId} onChange={(v) => set({ notifyRoleId: v })} roles={roles} /></FormRow>
            </div>
            <FormRow label={t("Support-Räume")} hint={t("Hierhin wird verschoben – ist der Übernehmende selbst in einem Sprachkanal, dorthin")}><ChannelMulti value={cfg.supportRoomIds} onChange={(v) => set({ supportRoomIds: v })} channels={channels} kind="voice" /></FormRow>
            <TemplateField label={t("Benachrichtigung")} value={cfg.message} onChange={(v) => set({ message: v })} vars={["user", "username", "waiting"]} max={500} rows={2} />
            <ToggleRow label={t("Mitglied per DM begrüßen")} checked={cfg.dmUser} onChange={(v) => set({ dmUser: v })} />
            {cfg.dmUser && <TemplateField label="DM-Text" value={cfg.dmMessage} onChange={(v) => set({ dmMessage: v })} vars={["username"]} max={500} rows={2} />}
          </div>
        </Panel>

        <div className="space-y-5">
          <Panel title={t("Warteschlange")} description={t("Live – aktualisiert beim Neuladen")}>
            {waiting.length === 0 ? <p className="text-sm text-muted-foreground">{t("Niemand wartet gerade. 🎉")}</p> : (
              <ol className="space-y-2 text-sm">{waiting.map((w, i) => <li key={w.id} className="flex justify-between"><span>{i + 1}. {w.userTag}</span><span className="text-xs text-muted-foreground">{t("seit")} {fmtRelative(new Date(w.joinedAt))}</span></li>)}</ol>
            )}
          </Panel>
          <Panel title={t("Letzte Anfragen")}>
            {recent.length === 0 ? <p className="text-sm text-muted-foreground">{t("Noch keine Anfragen.")}</p> : (
              <ul className="space-y-2 text-sm">
                {recent.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>{r.userTag}</span>
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      {r.handledByTag ? <Pill tone="success">{r.handledByTag} · {r.waitMin} {t("Min.")}</Pill> : r.left ? <Pill>{t("gegangen")}</Pill> : <Pill tone="warning">{t("wartet")}</Pill>}
                      {fmtRelative(new Date(r.joinedAt))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      <Panel title={t("Öffnungszeiten")} description={t("Innerhalb der Öffnungszeiten läuft die normale Wartemusik, außerhalb die Musik für „geschlossen“. Der Bot wechselt automatisch, auch während jemand wartet. Zeiten in deutscher Zeit (Europe/Berlin).")}>
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(Object.keys(WAITING_HOURS_MODES) as WaitingHoursMode[]).map((k) => (
              <Button key={k} type="button" size="sm" variant={cfg.hoursMode === k ? "default" : "outline"} onClick={() => set({ hoursMode: k })}>{WAITING_HOURS_MODES[k]}</Button>
            ))}
          </div>
          {cfg.hoursMode === "off" && <p className="text-sm text-muted-foreground">{t("Der Warteraum gilt immer als geöffnet – es läuft immer die normale Wartemusik.")}</p>}
          {cfg.hoursMode === "tickets" && (ticketHours
            ? <HoursStatus days={ticketHours} />
            : <p className="text-sm text-warning">{t("Die Ticket-Supportzeiten sind ausgeschaltet – der Warteraum gilt dann als immer geöffnet. Einschalten unter Bot-Einstellungen → Ticket-Panel.")}</p>)}
          {cfg.hoursMode === "custom" && (
            <>
              <HoursStatus days={cfg.hours} />
              <WeekHoursEditor days={cfg.hours} onChange={(hours) => set({ hours })} />
            </>
          )}
          {cfg.hoursMode !== "off" && (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-3">
                <ToggleRow label={t("Team auch außerhalb der Zeiten benachrichtigen")} hint={t("Aus: Das Team wird nachts nicht angepingt.")} checked={cfg.closedNotify} onChange={(v) => set({ closedNotify: v })} />
              </div>
              {cfg.dmUser && <TemplateField label={t("DM-Text außerhalb der Zeiten")} value={cfg.closedDmMessage} onChange={(v) => set({ closedDmMessage: v })} vars={["username", "next"]} max={500} rows={2} />}
            </div>
          )}
        </div>
      </Panel>

      <Panel title={t("Wartemusik")} description={t("MP3, OGG oder WAV bis 25 MB. Bitte nur Musik verwenden, für die ihr die Rechte habt (z. B. lizenzfreie Tracks).")}>
        <div className="grid gap-5 lg:grid-cols-2">
          <PlaylistBox title={t("🟢 Geöffnet")} hint={t("Läuft innerhalb der Öffnungszeiten (bzw. immer, ohne Öffnungszeiten).")} empty={t("Keine Titel – der Bot betritt den Warteraum dann ohne Musik.")} list={cfg.playlist} audio={audio} onChange={(playlist) => set({ playlist })} />
          <PlaylistBox title={t("🌙 Geschlossen")} hint={t("Läuft außerhalb der Öffnungszeiten.")} empty={t("Keine Titel – dann läuft auch außerhalb der Zeiten die normale Musik.")} list={cfg.closedPlaylist} audio={audio} onChange={(closedPlaylist) => set({ closedPlaylist })} disabled={cfg.hoursMode === "off"} />
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <NumberField label={t("Lautstärke")} suffix="%" value={cfg.volume} min={1} max={100} onChange={(v) => set({ volume: v })} />
          <div className="self-end"><ToggleRow label={t("Zufällige Reihenfolge")} checked={cfg.shuffle} onChange={(v) => set({ shuffle: v })} /></div>
        </div>
      </Panel>

      <Panel title={t("Hochgeladene Titel")} description={t("Alle Audiodateien – zum Anhören und Löschen. Hinzufügen zu einer Playlist über „Titel hinzufügen“.")} actions={<AssetUpload kind="audio" />}>
        {audio.length === 0 ? <p className="text-sm text-muted-foreground">{t("Noch keine Audiodateien.")}</p> : (
          <ul className="grid gap-2 lg:grid-cols-2">
            {audio.map((a) => (
              <li key={a.id} className="rounded-lg border p-2">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex min-w-0 items-center gap-2"><AudioIcon /><span className="truncate">{a.name}</span></span>
                  <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                    {cfg.playlist.includes(a.id) && <Pill tone="success">{t("geöffnet")}</Pill>}
                    {cfg.closedPlaylist.includes(a.id) && <Pill>{t("geschlossen")}</Pill>}
                    {(a.size / 1024 / 1024).toFixed(1)} MB <AssetDeleteButton asset={a} />
                  </span>
                </div>
                <audio controls preload="none" src={`/api/bot/assets/${a.id}`} className="mt-2 h-8 w-full" />
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <SaveBar onSave={save} pending={pending} dirty={dirty} onPublish={publish} publishing={publishing} hint={publishHint} />
    </div>
  );
}

/** Kleines YouTube-Symbol für Link-Einträge */
function YouTubeIcon() {
  return <svg viewBox="0 0 24 24" aria-label="YouTube" className="size-4 shrink-0 text-[#ff3b30]" fill="currentColor"><path d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8ZM9.7 15.1V8.9l5.8 3.1-5.8 3.1Z" /></svg>;
}

export function PlaylistBox({ title, hint, empty, list, audio, onChange, disabled, links, children }: {
  title: string; hint: string; empty: string; list: string[]; audio: Asset[]; onChange: (ids: string[]) => void; disabled?: boolean;
  /** Musik-Bot: YouTube-Links in der Liste erlauben (Link → bekannter Titel) */
  links?: Record<string, string>;
  children?: React.ReactNode;
}) {
  const isLink = (id: string) => !!links && id.startsWith("https://");
  const inList = list.filter((id) => isLink(id) || audio.some((a) => a.id === id));
  const name = (id: string) => (isLink(id) ? links?.[id] ?? id : audio.find((a) => a.id === id)?.name ?? id);
  const move = (i: number, d: -1 | 1) => {
    const next = [...inList];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  const free = audio.filter((a) => !inList.includes(a.id));
  return (
    <div className={disabled ? "opacity-50" : undefined}>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-sm font-medium">{title} ({inList.length})</span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button size="sm" variant="outline" disabled={disabled || free.length === 0}><Plus /> {t("Titel hinzufügen")}</Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-h-72 w-64 overflow-y-auto">
            {free.map((a) => <DropdownMenuItem key={a.id} onSelect={() => onChange([...inList, a.id])}><AudioIcon /> <span className="truncate">{a.name}</span></DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <p className="mb-2 text-xs text-muted-foreground">{disabled ? t("Erst Öffnungszeiten einstellen, dann wird diese Playlist genutzt.") : hint}</p>
      {children}
      {inList.length === 0 ? <p className="rounded-lg border border-dashed px-3 py-3 text-sm text-muted-foreground">{empty}</p> : (
        <ol className="space-y-1.5">
          {inList.map((id, i) => (
            <li key={id} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-sm">
              <span className="flex min-w-0 items-center gap-2">{isLink(id) ? <YouTubeIcon /> : <AudioIcon />}<span className="truncate" title={isLink(id) ? id : undefined}>{i + 1}. {name(id)}</span></span>
              <span className="flex shrink-0">
                <Button size="icon-sm" variant="ghost" aria-label={t("Nach oben")} disabled={disabled || i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
                <Button size="icon-sm" variant="ghost" aria-label={t("Nach unten")} disabled={disabled || i === inList.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
                <Button size="icon-sm" variant="ghost" aria-label={`${name(id)} entfernen`} disabled={disabled} onClick={() => onChange(inList.filter((x) => x !== id))}><X /></Button>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
