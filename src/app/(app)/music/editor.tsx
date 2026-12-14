"use client";

import { useState } from "react";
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
    if (!url) return void toast.error("Das ist weder eine radio.de-Senderseite (…/s/sender) noch eine Stream-Adresse.");
    if (cfg.stations.includes(url)) return void toast.error("Dieser Sender ist schon in der Liste.");
    if (cfg.stations.length >= 25) return void toast.error("Höchstens 25 Sender.");
    set({ stations: [...cfg.stations, url] });
    setStation("");
    toast.success("Sender hinzugefügt – zum Übernehmen speichern.");
  };
  const moveStation = (i: number, d: -1 | 1) => {
    const next = [...cfg.stations];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    set({ stations: next });
  };
  const stationLabel = (url: string) => { const id = radioDeStationId(url); return id ? `radio.de · ${id}` : url; };
  const addLink = () => {
    const url = normalizeYouTubeUrl(link);
    if (!url) return void toast.error("Das ist kein gültiger YouTube-Link (Video, Short oder youtu.be).");
    if (cfg.playlist.includes(url)) return void toast.error("Dieser Link ist schon in der Playlist.");
    if (cfg.playlist.length >= 200) return void toast.error("Die Playlist ist voll (max. 200 Einträge).");
    set({ playlist: [...cfg.playlist, url] });
    setLink("");
    toast.success("Link hinzugefügt – zum Übernehmen speichern.");
  };

  return (
    <div className="space-y-5">
      <Panel title="Jetzt läuft" description={bot.online ? "Live vom Musik-Bot – aktualisiert beim Neuladen." : "Der Musik-Bot ist gerade nicht verbunden."}
        actions={<Button size="sm" variant="outline" disabled={!bot.nowPlaying || tokenPending} onClick={() => run(() => skipMusicTrack({}))}><SkipForward /> Überspringen</Button>}>
        {bot.nowPlaying ? (
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg border bg-white/[0.03] text-lg">🎵</span>
            <div className="min-w-0">
              <p className="truncate font-medium">{bot.nowPlaying}</p>
              {bot.next && <p className="truncate text-sm text-muted-foreground">Als Nächstes: {bot.next}</p>}
            </div>
          </div>
        ) : <p className="text-sm text-muted-foreground">Gerade läuft nichts{cfg.onlyWithListeners ? " – der Bot spielt, sobald jemand den Musik-Kanal betritt." : "."}</p>}
      </Panel>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Bot-Konto" description="Der Musik-Bot ist ein eigenes, separates Discord-Bot-Konto – unabhängig vom Haupt-Bot und dem Support-Warteraum.">
          <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
            {bot.online ? <Pill tone="success">Online</Pill> : <Pill>{bot.tokenMasked ? "Offline" : "Nicht eingerichtet"}</Pill>}
            {bot.tag && <span className="text-muted-foreground">{bot.tag}</span>}
            {bot.nowPlaying && <span className="truncate text-muted-foreground">· 🎵 {bot.nowPlaying}</span>}
          </div>
          {bot.error && bot.tokenMasked && <p className="mb-3 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning">{bot.error}</p>}
          <FormRow label="Bot-Token" htmlFor="musicToken" hint={bot.tokenMasked ? `Gespeichert: ${bot.tokenMasked}. Wird verschlüsselt gespeichert und nie angezeigt.` : "Discord Developer Portal → neue Anwendung → Bot → „Token zurücksetzen“."}>
            <div className="flex gap-2">
              <Input id="musicToken" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder={bot.tokenMasked ?? "Token einfügen"} />
              <Button disabled={!token.trim() || tokenPending} onClick={() => run(() => saveMusicBotToken({ token }), { onSuccess: () => setToken("") })}>Speichern</Button>
              {bot.tokenMasked && <ConfirmButton title="Token des Musik-Bots entfernen?" variant="ghost" size="default" pending={tokenPending} onConfirm={() => run(() => removeMusicBotToken({}))}><Trash2 /></ConfirmButton>}
            </div>
          </FormRow>
          {bot.invite && (
            <Button asChild variant="outline" className="mt-4">
              <a href={bot.invite} target="_blank" rel="noreferrer"><ExternalLink /> Musik-Bot auf den Server einladen</a>
            </Button>
          )}
          <p className="mt-3 text-xs text-muted-foreground">Rechte: Kanal ansehen, Nachrichten senden, Links einbetten, Verlauf lesen, Verbinden, Sprechen. Keine Privileged Intents nötig.</p>
        </Panel>

        <Panel title="Kanal & Wiedergabe">
          <div className="space-y-4">
            <FormRow label="Musik-Kanal (Sprachkanal)"><ChannelSelect value={cfg.voiceChannelId} onChange={(v) => set({ voiceChannelId: v })} channels={channels} kind="voice" /></FormRow>
            <NumberField label="Lautstärke" suffix="%" value={cfg.volume} min={1} max={100} onChange={(v) => set({ volume: v })} />
            <ToggleRow label="Zufällige Reihenfolge" hint="Nur für die Playlist." checked={cfg.shuffle} onChange={(v) => set({ shuffle: v })} />
            <ToggleRow label="Nur spielen, wenn jemand im Kanal ist" hint="Der Bot betritt den Kanal, sobald jemand reinkommt, und geht, wenn er leer ist." checked={cfg.onlyWithListeners} onChange={(v) => set({ onlyWithListeners: v })} />
            <ToggleRow label="„Jetzt läuft“ im Chat des Sprachkanals" hint="Mit Knopf „Überspringen“ bzw. „Nächster Sender“. Die alte Anzeige wird jeweils ersetzt, damit der Chat sauber bleibt." checked={cfg.announceInChat} onChange={(v) => set({ announceInChat: v })} />
            <ToggleRow label="Lautstärke im Chat einstellen" hint="Knöpfe 🔉 Leiser / 🔊 Lauter (10er-Schritte) unter „Jetzt läuft“. Die neue Lautstärke wird gespeichert und erscheint auch hier." checked={cfg.volumeInChat} onChange={(v) => set({ volumeInChat: v })} />
            <FormRow label="Wer darf steuern?" hint="Überspringen, Sender wechseln und Lautstärke. Leer = jeder, der im Musik-Kanal ist. Sonst nur Mitglieder mit diesen Rollen (und auch nur im Kanal).">
              <RoleMulti value={cfg.skipRoleIds} onChange={(v) => set({ skipRoleIds: v })} roles={roles} />
            </FormRow>
            <ToggleRow label="Aktuellen Titel als Status zeigen" hint="„Hört … zu“ im Profil des Musik-Bots." checked={cfg.showNowPlaying} onChange={(v) => set({ showNowPlaying: v })} />
          </div>
        </Panel>
      </div>

      <Panel title="Was soll laufen?" description="Der Bot spielt entweder eure Playlist oder einen Radio-Sender. Umschalten greift nach dem Speichern innerhalb von 15 Sekunden.">
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Quelle">
          {([["playlist", ListMusic, "Playlist", "Hochgeladene Titel und YouTube-Links"], ["radio", Radio, "Radio", "Live-Sender von radio.de oder eine Stream-Adresse"]] as const).map(([key, Icon, label, desc]) => (
            <button key={key} type="button" role="radio" aria-checked={cfg.source === key} onClick={() => set({ source: key })}
              className={cn("flex items-start gap-3 rounded-xl border p-3 text-left transition-colors", cfg.source === key ? "border-white/60 bg-white/[0.06]" : "hover:bg-white/[0.03]")}>
              <Icon className="mt-0.5 size-5 shrink-0" />
              <span><span className="block font-medium">{label}</span><span className="block text-xs text-muted-foreground">{desc}</span></span>
            </button>
          ))}
        </div>
      </Panel>

      <Panel title="📻 Radio-Sender" description={cfg.source === "radio" ? "Aktiv. „Nächster Sender“ im Chat wechselt durch die Liste." : "Gerade nicht aktiv – oben auf „Radio“ umschalten."} className={cfg.source === "radio" ? undefined : "opacity-60"}>
        <form className="mb-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); addStation(station); }}>
          <Input value={station} onChange={(e) => setStation(e.target.value)} placeholder={`radio.de-Link, z. B. ${EXAMPLE_STATION}`} aria-label="Radio-Sender" className="min-w-0 flex-1" />
          <Button type="submit" size="sm" variant="outline" disabled={!station.trim()}><Radio /> Sender hinzufügen</Button>
          {!cfg.stations.includes(EXAMPLE_STATION) && <Button type="button" size="sm" variant="ghost" onClick={() => addStation(EXAMPLE_STATION)}>Beispiel: Sunshine Live</Button>}
        </form>
        <p className="mb-2 text-xs text-muted-foreground">Senderseite auf radio.de öffnen und den Link aus der Adresszeile einfügen (…/s/sendername). Direkte Stream-Adressen (MP3/AAC) gehen auch. Den aktuellen Song zeigt der Bot bei radio.de-Sendern automatisch an.</p>
        {cfg.stations.length === 0 ? <p className="rounded-lg border border-dashed px-3 py-3 text-sm text-muted-foreground">Noch kein Sender.</p> : (
          <ol className="space-y-1.5">
            {cfg.stations.map((url, i) => (
              <li key={url} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-sm">
                <span className="flex min-w-0 items-center gap-2"><Radio className="size-4 shrink-0" /><span className="truncate" title={url}>{i + 1}. {stationLabel(url)}</span></span>
                <span className="flex shrink-0">
                  <Button size="icon-sm" variant="ghost" aria-label="Nach oben" disabled={i === 0} onClick={() => moveStation(i, -1)}><ArrowUp /></Button>
                  <Button size="icon-sm" variant="ghost" aria-label="Nach unten" disabled={i === cfg.stations.length - 1} onClick={() => moveStation(i, 1)}><ArrowDown /></Button>
                  <Button size="icon-sm" variant="ghost" aria-label={`${stationLabel(url)} entfernen`} onClick={() => set({ stations: cfg.stations.filter((x) => x !== url) })}><X /></Button>
                </span>
              </li>
            ))}
          </ol>
        )}
      </Panel>

      <Panel title="Playlist" description={cfg.source === "playlist" ? "Aktiv. Läuft in Dauerschleife. Bitte nur Musik verwenden, für die ihr die Rechte habt." : "Gerade nicht aktiv – oben auf „Playlist“ umschalten."} className={cfg.source === "playlist" ? undefined : "opacity-60"}>
        <PlaylistBox title="🎵 Playlist" hint="Hochgeladene Titel und YouTube-Links mischen. Reihenfolge per Pfeil ändern – oder „Zufällige Reihenfolge“ einschalten. Den Titel eines Links zeigt der Bot an, sobald er ihn einmal gespielt hat." empty="Keine Titel – der Musik-Bot bleibt dann still." list={cfg.playlist} audio={audio} links={linkTitles} onChange={(playlist) => set({ playlist })}>
          <form className="mb-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); addLink(); }}>
            <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="YouTube-Link einfügen, z. B. https://youtu.be/…" aria-label="YouTube-Link" className="min-w-0" />
            <Button type="submit" size="sm" variant="outline" disabled={!link.trim()}><Link2 /> Link hinzufügen</Button>
          </form>
        </PlaylistBox>
      </Panel>

      <Panel title="Musikbibliothek" description="MP3, OGG oder WAV bis 25 MB, mehrere auf einmal möglich. Eigene Bibliothek des Musik-Bots – getrennt von der Wartemusik." actions={<AssetUpload kind="music" label="Titel hochladen" />}>
        {audio.length === 0 ? <p className="text-sm text-muted-foreground">Noch keine Titel – lade oben rechts MP3s hoch und füge sie dann der Playlist hinzu.</p> : (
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
