"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
import { ArrowDown, ArrowUp, ExternalLink, Link2, ListMusic, Radio, SkipForward, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmButton, FormRow } from "@/components/common/form";
import { Panel, Pill } from "@/components/common/page";
import { useAction } from "@/components/common/use-action";
import type { ModuleConfig } from "@/lib/bot/modules";
import { normalizeYouTubeUrl } from "@/lib/youtube";
import { EXAMPLE_STATION, normalizeStationUrl, radioDeStationId } from "@/lib/radio";
import { cn } from "@/lib/utils";
import { AssetDeleteButton, AssetUpload, AudioIcon, ChannelSelect, NumberField, RoleMulti, SaveBar, ToggleRow, useModuleConfig, type Asset, type Channel, type DRole } from "../bot/ui";
import { PlaylistBox } from "../bot/waiting-room/editor";
import { removeMusicBotToken, saveMusicBotToken, skipMusicTrack } from "./actions";

type Cfg = ModuleConfig<"music">;
type BotInfo = { tokenMasked: string | null; invite: string | null; online: boolean; tag: string | null; nowPlaying: string | null; next: string | null; error: string | null };

export function MusicEditor({ initial, channels, roles, audio, bot, linkTitles }: { initial: Cfg; channels: Channel[]; roles: DRole[]; audio: Asset[]; bot: BotInfo; linkTitles: Record<string, string> }) {
  const { cfg, set, save, pending, dirty, publish, publishing, publishHint } = useModuleConfig<Cfg>("music", initial);
  const { run, pending: tokenPending } = useAction();
  const [token, setToken] = useState("");
  const [link, setLink] = useState("");
  const [station, setStation] = useState("");
  const addStation = (raw: string) => {
    const url = normalizeStationUrl(raw);
    if (!url) return void toast.error(t("Das ist weder eine radio.de-Senderseite (…/s/sender) noch eine Stream-Adresse."));
    if (cfg.stations.includes(url)) return void toast.error(t("Dieser Sender ist schon in der Liste."));
    if (cfg.stations.length >= 25) return void toast.error(t("Höchstens 25 Sender."));
    set({ stations: [...cfg.stations, url] });
    setStation("");
    toast.success(t("Sender hinzugefügt – zum Übernehmen speichern."));
  };
  const moveStation = (i: number, d: -1 | 1) => {
    const next = [...cfg.stations];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    set({ stations: next });
  };
  const stationLabel = (url: string) => { const id = radioDeStationId(url); return id ? `radio.de · ${id}` : url; };
  const addLink = () => {
    const url = normalizeYouTubeUrl(link);
    if (!url) return void toast.error(t("Das ist kein gültiger YouTube-Link (Video, Short oder youtu.be)."));
    if (cfg.playlist.includes(url)) return void toast.error(t("Dieser Link ist schon in der Playlist."));
    if (cfg.playlist.length >= 200) return void toast.error(t("Die Playlist ist voll (max. 200 Einträge)."));
    set({ playlist: [...cfg.playlist, url] });
    setLink("");
    toast.success(t("Link hinzugefügt – zum Übernehmen speichern."));
  };

  return (
    <div className="space-y-5">
      <Panel title={t("Jetzt läuft")} description={bot.online ? t("Live vom Musik-Bot – aktualisiert beim Neuladen.") : t("Der Musik-Bot ist gerade nicht verbunden.")}
        actions={<Button size="sm" variant="outline" disabled={!bot.nowPlaying || tokenPending} onClick={() => run(() => skipMusicTrack({}))}><SkipForward /> {t("Überspringen")}</Button>}>
        {bot.nowPlaying ? (
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg border bg-white/[0.03] text-lg">🎵</span>
            <div className="min-w-0">
              <p className="truncate font-medium">{bot.nowPlaying}</p>
              {bot.next && <p className="truncate text-sm text-muted-foreground">{t("Als Nächstes:")} {bot.next}</p>}
            </div>
          </div>
        ) : <p className="text-sm text-muted-foreground">{t("Gerade läuft nichts")}{cfg.onlyWithListeners ? t(" – der Bot spielt, sobald jemand den Musik-Kanal betritt.") : "."}</p>}
      </Panel>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title={t("Bot-Konto")} description={t("Der Musik-Bot ist ein eigenes, separates Discord-Bot-Konto – unabhängig vom Haupt-Bot und dem Support-Warteraum.")}>
          <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
            {bot.online ? <Pill tone="success">Online</Pill> : <Pill>{bot.tokenMasked ? "Offline" : t("Nicht eingerichtet")}</Pill>}
            {bot.tag && <span className="text-muted-foreground">{bot.tag}</span>}
            {bot.nowPlaying && <span className="truncate text-muted-foreground">· 🎵 {bot.nowPlaying}</span>}
          </div>
          {bot.error && bot.tokenMasked && <p className="mb-3 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning">{bot.error}</p>}
          <FormRow label={t("Bot-Token")} htmlFor="musicToken" hint={bot.tokenMasked ? t("Gespeichert: {0}. Wird verschlüsselt gespeichert und nie angezeigt.", bot.tokenMasked) : t("Discord Developer Portal → neue Anwendung → Bot → „Token zurücksetzen“.")}>
            <div className="flex gap-2">
              <Input id="musicToken" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder={bot.tokenMasked ?? t("Token einfügen")} />
              <Button disabled={!token.trim() || tokenPending} onClick={() => run(() => saveMusicBotToken({ token }), { onSuccess: () => setToken("") })}>{t("Speichern")}</Button>
              {bot.tokenMasked && <ConfirmButton title={t("Token des Musik-Bots entfernen?")} variant="ghost" size="default" pending={tokenPending} onConfirm={() => run(() => removeMusicBotToken({}))}><Trash2 /></ConfirmButton>}
            </div>
          </FormRow>
          {bot.invite && (
            <Button asChild variant="outline" className="mt-4">
              <a href={bot.invite} target="_blank" rel="noreferrer"><ExternalLink /> {t("Musik-Bot auf den Server einladen")}</a>
            </Button>
          )}
          <p className="mt-3 text-xs text-muted-foreground">{t("Rechte: Kanal ansehen, Nachrichten senden, Links einbetten, Verlauf lesen, Verbinden, Sprechen. Keine Privileged Intents nötig.")}</p>
        </Panel>

        <Panel title={t("Kanal & Wiedergabe")}>
          <div className="space-y-4">
            <FormRow label={t("Musik-Kanal (Sprachkanal)")}><ChannelSelect value={cfg.voiceChannelId} onChange={(v) => set({ voiceChannelId: v })} channels={channels} kind="voice" /></FormRow>
            <NumberField label={t("Lautstärke")} suffix="%" value={cfg.volume} min={1} max={100} onChange={(v) => set({ volume: v })} />
            <ToggleRow label={t("Zufällige Reihenfolge")} hint={t("Nur für die Playlist.")} checked={cfg.shuffle} onChange={(v) => set({ shuffle: v })} />
            <ToggleRow label={t("Nur spielen, wenn jemand im Kanal ist")} hint={t("Der Bot betritt den Kanal, sobald jemand reinkommt, und geht, wenn er leer ist.")} checked={cfg.onlyWithListeners} onChange={(v) => set({ onlyWithListeners: v })} />
            <ToggleRow label={t("„Jetzt läuft“ im Chat des Sprachkanals")} hint={t("Mit Knopf „Überspringen“ bzw. „Nächster Sender“. Die alte Anzeige wird jeweils ersetzt, damit der Chat sauber bleibt.")} checked={cfg.announceInChat} onChange={(v) => set({ announceInChat: v })} />
            <ToggleRow label={t("Lautstärke im Chat einstellen")} hint={t("Knöpfe 🔉 Leiser / 🔊 Lauter (10er-Schritte) unter „Jetzt läuft“. Die neue Lautstärke wird gespeichert und erscheint auch hier.")} checked={cfg.volumeInChat} onChange={(v) => set({ volumeInChat: v })} />
            <FormRow label={t("Wer darf steuern?")} hint={t("Überspringen, Sender wechseln und Lautstärke. Leer = jeder, der im Musik-Kanal ist. Sonst nur Mitglieder mit diesen Rollen (und auch nur im Kanal).")}>
              <RoleMulti value={cfg.skipRoleIds} onChange={(v) => set({ skipRoleIds: v })} roles={roles} />
            </FormRow>
            <ToggleRow label={t("Aktuellen Titel als Status zeigen")} hint={t("„Hört … zu“ im Profil des Musik-Bots.")} checked={cfg.showNowPlaying} onChange={(v) => set({ showNowPlaying: v })} />
          </div>
        </Panel>
      </div>

      <Panel title={t("Was soll laufen?")} description={t("Der Bot spielt entweder eure Playlist oder einen Radio-Sender. Umschalten greift nach dem Speichern innerhalb von 15 Sekunden.")}>
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t("Quelle")}>
          {([["playlist", ListMusic, "Playlist", t("Hochgeladene Titel und YouTube-Links")], ["radio", Radio, "Radio", t("Live-Sender von radio.de oder eine Stream-Adresse")]] as const).map(([key, Icon, label, desc]) => (
            <button key={key} type="button" role="radio" aria-checked={cfg.source === key} onClick={() => set({ source: key })}
              className={cn("flex items-start gap-3 rounded-xl border p-3 text-left transition-colors", cfg.source === key ? "border-white/60 bg-white/[0.06]" : "hover:bg-white/[0.03]")}>
              <Icon className="mt-0.5 size-5 shrink-0" />
              <span><span className="block font-medium">{label}</span><span className="block text-xs text-muted-foreground">{desc}</span></span>
            </button>
          ))}
        </div>
      </Panel>

      <Panel title={t("📻 Radio-Sender")} description={cfg.source === "radio" ? t("Aktiv. „Nächster Sender“ im Chat wechselt durch die Liste.") : t("Gerade nicht aktiv – oben auf „Radio“ umschalten.")} className={cfg.source === "radio" ? undefined : "opacity-60"}>
        <form className="mb-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); addStation(station); }}>
          <Input value={station} onChange={(e) => setStation(e.target.value)} placeholder={`radio.de-Link, z. B. ${EXAMPLE_STATION}`} aria-label={t("Radio-Sender")} className="min-w-0 flex-1" />
          <Button type="submit" size="sm" variant="outline" disabled={!station.trim()}><Radio /> {t("Sender hinzufügen")}</Button>
          {!cfg.stations.includes(EXAMPLE_STATION) && <Button type="button" size="sm" variant="ghost" onClick={() => addStation(EXAMPLE_STATION)}>{t("Beispiel: Sunshine Live")}</Button>}
        </form>
        <p className="mb-2 text-xs text-muted-foreground">{t("Senderseite auf radio.de öffnen und den Link aus der Adresszeile einfügen (…/s/sendername). Direkte Stream-Adressen (MP3/AAC) gehen auch. Den aktuellen Song zeigt der Bot bei radio.de-Sendern automatisch an.")}</p>
        {cfg.stations.length === 0 ? <p className="rounded-lg border border-dashed px-3 py-3 text-sm text-muted-foreground">{t("Noch kein Sender.")}</p> : (
          <ol className="space-y-1.5">
            {cfg.stations.map((url, i) => (
              <li key={url} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-sm">
                <span className="flex min-w-0 items-center gap-2"><Radio className="size-4 shrink-0" /><span className="truncate" title={url}>{i + 1}. {stationLabel(url)}</span></span>
                <span className="flex shrink-0">
                  <Button size="icon-sm" variant="ghost" aria-label={t("Nach oben")} disabled={i === 0} onClick={() => moveStation(i, -1)}><ArrowUp /></Button>
                  <Button size="icon-sm" variant="ghost" aria-label={t("Nach unten")} disabled={i === cfg.stations.length - 1} onClick={() => moveStation(i, 1)}><ArrowDown /></Button>
                  <Button size="icon-sm" variant="ghost" aria-label={`${stationLabel(url)} entfernen`} onClick={() => set({ stations: cfg.stations.filter((x) => x !== url) })}><X /></Button>
                </span>
              </li>
            ))}
          </ol>
        )}
      </Panel>

      <Panel title="Playlist" description={cfg.source === "playlist" ? t("Aktiv. Läuft in Dauerschleife. Bitte nur Musik verwenden, für die ihr die Rechte habt.") : t("Gerade nicht aktiv – oben auf „Playlist“ umschalten.")} className={cfg.source === "playlist" ? undefined : "opacity-60"}>
        <PlaylistBox title="🎵 Playlist" hint={t("Hochgeladene Titel und YouTube-Links mischen. Reihenfolge per Pfeil ändern – oder „Zufällige Reihenfolge“ einschalten. Den Titel eines Links zeigt der Bot an, sobald er ihn einmal gespielt hat.")} empty={t("Keine Titel – der Musik-Bot bleibt dann still.")} list={cfg.playlist} audio={audio} links={linkTitles} onChange={(playlist) => set({ playlist })}>
          <form className="mb-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); addLink(); }}>
            <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder={t("YouTube-Link einfügen, z. B. https://youtu.be/…")} aria-label={t("YouTube-Link")} className="min-w-0" />
            <Button type="submit" size="sm" variant="outline" disabled={!link.trim()}><Link2 /> {t("Link hinzufügen")}</Button>
          </form>
        </PlaylistBox>
      </Panel>

      <Panel title={t("Musikbibliothek")} description={t("MP3, OGG oder WAV bis 25 MB, mehrere auf einmal möglich. Eigene Bibliothek des Musik-Bots – getrennt von der Wartemusik.")} actions={<AssetUpload kind="music" label={t("Titel hochladen")} />}>
        {audio.length === 0 ? <p className="text-sm text-muted-foreground">{t("Noch keine Titel – lade oben rechts MP3s hoch und füge sie dann der Playlist hinzu.")}</p> : (
          <ul className="grid gap-2 lg:grid-cols-2">
            {audio.map((a) => (
              <li key={a.id} className="rounded-lg border p-2">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex min-w-0 items-center gap-2"><AudioIcon /><span className="truncate">{a.name}</span></span>
                  <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                    {cfg.playlist.includes(a.id) && <Pill tone="success">Playlist</Pill>}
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
