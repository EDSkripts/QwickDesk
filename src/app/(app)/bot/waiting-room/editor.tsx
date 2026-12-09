"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormRow } from "@/components/common/form";
import { Panel, Pill, StatCard } from "@/components/common/page";
import { fmtRelative } from "@/lib/format";
import type { ModuleConfig } from "@/lib/bot/modules";
import {
  AssetDeleteButton, AssetUpload, AudioIcon, ChannelMulti, ChannelSelect, NumberField, RoleSelect, SaveBar, TemplateField, ToggleRow, useModuleConfig,
  type Asset, type Channel, type DRole,
} from "../ui";

type Cfg = ModuleConfig<"waitingRoom">;
type Waiting = { id: string; userTag: string; joinedAt: string };
type Recent = { id: string; userTag: string; joinedAt: string; handledByTag: string | null; waitMin: number | null; left: boolean };

export function WaitingRoomEditor({ initial, channels, roles, audio, waiting, stats, recent }: {
  initial: Cfg; channels: Channel[]; roles: DRole[]; audio: Asset[]; waiting: Waiting[];
  stats: { sessions: number; handled: number; left: number; avgWaitMin: number | null }; recent: Recent[];
}) {
  const { cfg, set, save, pending, dirty } = useModuleConfig<Cfg>("waitingRoom", initial);
  const inList = cfg.playlist.filter((id) => audio.some((a) => a.id === id));
  const move = (i: number, d: -1 | 1) => {
    const next = [...inList];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    set({ playlist: next });
  };
  const toggle = (id: string, on: boolean) => set({ playlist: on ? [...inList, id] : inList.filter((x) => x !== id) });
  const name = (id: string) => audio.find((a) => a.id === id)?.name ?? id;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="Wartet gerade" value={waiting.length} />
        <StatCard label="Anfragen (7 Tage)" value={stats.sessions} />
        <StatCard label="Übernommen" value={stats.handled} hint={stats.left ? `${stats.left} vorher gegangen` : undefined} />
        <StatCard label="Ø Wartezeit" value={stats.avgWaitMin === null ? "—" : `${stats.avgWaitMin} Min.`} />
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Ablauf" description="Betritt jemand den Warteraum, spielt der Bot Musik und benachrichtigt das Team. Per Klick auf „Übernehmen“ wird das Mitglied in einen Support-Raum verschoben.">
          <div className="space-y-4">
            <FormRow label="Warteraum (Sprachkanal)"><ChannelSelect value={cfg.voiceChannelId} onChange={(v) => set({ voiceChannelId: v })} channels={channels} kind="voice" /></FormRow>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormRow label="Team-Benachrichtigung in"><ChannelSelect value={cfg.notifyChannelId} onChange={(v) => set({ notifyChannelId: v })} channels={channels} /></FormRow>
              <FormRow label="Rolle anpingen"><RoleSelect value={cfg.notifyRoleId} onChange={(v) => set({ notifyRoleId: v })} roles={roles} /></FormRow>
            </div>
            <FormRow label="Support-Räume" hint="Hierhin wird verschoben – ist der Übernehmende selbst in einem Sprachkanal, dorthin"><ChannelMulti value={cfg.supportRoomIds} onChange={(v) => set({ supportRoomIds: v })} channels={channels} kind="voice" /></FormRow>
            <TemplateField label="Benachrichtigung" value={cfg.message} onChange={(v) => set({ message: v })} vars={["user", "username", "waiting"]} max={500} rows={2} />
            <ToggleRow label="Mitglied per DM begrüßen" checked={cfg.dmUser} onChange={(v) => set({ dmUser: v })} />
            {cfg.dmUser && <TemplateField label="DM-Text" value={cfg.dmMessage} onChange={(v) => set({ dmMessage: v })} vars={["username"]} max={500} rows={2} />}
          </div>
        </Panel>

        <div className="space-y-5">
          <Panel title="Warteschlange" description="Live – aktualisiert beim Neuladen">
            {waiting.length === 0 ? <p className="text-sm text-muted-foreground">Niemand wartet gerade. 🎉</p> : (
              <ol className="space-y-2 text-sm">{waiting.map((w, i) => <li key={w.id} className="flex justify-between"><span>{i + 1}. {w.userTag}</span><span className="text-xs text-muted-foreground">seit {fmtRelative(new Date(w.joinedAt))}</span></li>)}</ol>
            )}
          </Panel>
          <Panel title="Letzte Anfragen">
            {recent.length === 0 ? <p className="text-sm text-muted-foreground">Noch keine Anfragen.</p> : (
              <ul className="space-y-2 text-sm">
                {recent.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>{r.userTag}</span>
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      {r.handledByTag ? <Pill tone="success">{r.handledByTag} · {r.waitMin} Min.</Pill> : r.left ? <Pill>gegangen</Pill> : <Pill tone="warning">wartet</Pill>}
                      {fmtRelative(new Date(r.joinedAt))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      <Panel title="Wartemusik" description="MP3, OGG oder WAV bis 25 MB. Bitte nur Musik verwenden, für die ihr die Rechte habt (z. B. lizenzfreie Tracks)." actions={<AssetUpload kind="audio" onUploaded={(a) => set({ playlist: [...inList, a.id] })} />}>
        <div className="grid gap-5 lg:grid-cols-2">
          <div>
            <div className="mb-2 text-sm font-medium">Playlist ({inList.length})</div>
            {inList.length === 0 ? <p className="text-sm text-muted-foreground">Keine Titel – der Bot betritt den Warteraum dann ohne Musik.</p> : (
              <ol className="space-y-1.5">
                {inList.map((id, i) => (
                  <li key={id} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-sm">
                    <span className="flex min-w-0 items-center gap-2"><AudioIcon /><span className="truncate">{i + 1}. {name(id)}</span></span>
                    <span className="flex shrink-0">
                      <Button size="icon-sm" variant="ghost" aria-label="Nach oben" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
                      <Button size="icon-sm" variant="ghost" aria-label="Nach unten" disabled={i === inList.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
                    </span>
                  </li>
                ))}
              </ol>
            )}
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <NumberField label="Lautstärke" suffix="%" value={cfg.volume} min={1} max={100} onChange={(v) => set({ volume: v })} />
              <div className="self-end"><ToggleRow label="Zufällige Reihenfolge" checked={cfg.shuffle} onChange={(v) => set({ shuffle: v })} /></div>
            </div>
          </div>
          <div>
            <div className="mb-2 text-sm font-medium">Hochgeladene Titel</div>
            {audio.length === 0 ? <p className="text-sm text-muted-foreground">Noch keine Audiodateien.</p> : (
              <ul className="space-y-2">
                {audio.map((a) => (
                  <li key={a.id} className="rounded-lg border p-2">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <label className="flex min-w-0 items-center gap-2"><input type="checkbox" className="accent-[#4f8cff]" checked={inList.includes(a.id)} onChange={(e) => toggle(a.id, e.target.checked)} /><span className="truncate">{a.name}</span></label>
                      <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">{(a.size / 1024 / 1024).toFixed(1)} MB <AssetDeleteButton asset={a} /></span>
                    </div>
                    <audio controls preload="none" src={`/api/bot/assets/${a.id}`} className="mt-2 h-8 w-full" />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Panel>
      <SaveBar onSave={save} pending={pending} dirty={dirty} />
    </div>
  );
}
