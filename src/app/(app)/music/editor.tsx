"use client";

import { useState } from "react";
import { ExternalLink, SkipForward, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmButton, FormRow } from "@/components/common/form";
import { Panel, Pill } from "@/components/common/page";
import { useAction } from "@/components/common/use-action";
import type { ModuleConfig } from "@/lib/bot/modules";
import { AssetDeleteButton, AssetUpload, AudioIcon, ChannelSelect, NumberField, RoleMulti, SaveBar, ToggleRow, useModuleConfig, type Asset, type Channel, type DRole } from "../bot/ui";
import { PlaylistBox } from "../bot/waiting-room/editor";
import { removeMusicBotToken, saveMusicBotToken, skipMusicTrack } from "./actions";

type Cfg = ModuleConfig<"music">;
type BotInfo = { tokenMasked: string | null; invite: string | null; online: boolean; tag: string | null; nowPlaying: string | null; next: string | null; error: string | null };

export function MusicEditor({ initial, channels, roles, audio, bot }: { initial: Cfg; channels: Channel[]; roles: DRole[]; audio: Asset[]; bot: BotInfo }) {
  const { cfg, set, save, pending, dirty, publish, publishing, publishHint } = useModuleConfig<Cfg>("music", initial);
  const { run, pending: tokenPending } = useAction();
  const [token, setToken] = useState("");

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
            <ToggleRow label="Zufällige Reihenfolge" checked={cfg.shuffle} onChange={(v) => set({ shuffle: v })} />
            <ToggleRow label="Nur spielen, wenn jemand im Kanal ist" hint="Der Bot betritt den Kanal, sobald jemand reinkommt, und geht, wenn er leer ist." checked={cfg.onlyWithListeners} onChange={(v) => set({ onlyWithListeners: v })} />
            <ToggleRow label="„Jetzt läuft“ im Chat des Sprachkanals" hint="Mit Knopf „Überspringen“. Die alte Anzeige wird jeweils ersetzt, damit der Chat sauber bleibt." checked={cfg.announceInChat} onChange={(v) => set({ announceInChat: v })} />
            <FormRow label="Wer darf überspringen?" hint="Leer = jeder, der im Musik-Kanal ist. Sonst nur Mitglieder mit diesen Rollen (und auch nur im Kanal).">
              <RoleMulti value={cfg.skipRoleIds} onChange={(v) => set({ skipRoleIds: v })} roles={roles} />
            </FormRow>
            <ToggleRow label="Aktuellen Titel als Status zeigen" hint="„Hört … zu“ im Profil des Musik-Bots." checked={cfg.showNowPlaying} onChange={(v) => set({ showNowPlaying: v })} />
          </div>
        </Panel>
      </div>

      <Panel title="Playlist" description="Läuft in Dauerschleife. Bitte nur Musik verwenden, für die ihr die Rechte habt (z. B. lizenzfreie Tracks).">
        <PlaylistBox title="🎵 Playlist" hint="Reihenfolge per Pfeil ändern – oder „Zufällige Reihenfolge“ einschalten." empty="Keine Titel – der Musik-Bot bleibt dann still." list={cfg.playlist} audio={audio} onChange={(playlist) => set({ playlist })} />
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
