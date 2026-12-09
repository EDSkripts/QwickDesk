"use client";

import { useState } from "react";
import { Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmButton, FormRow, NativeSelect } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { EmptyState, Panel, Pill } from "@/components/common/page";
import { fmtRelative } from "@/lib/format";
import type { ModuleConfig } from "@/lib/bot/modules";
import { ChannelSelect, NumberField, RoleSelect, SaveBar, TemplateField, ToggleRow, useModuleConfig, type Channel, type DRole } from "../ui";
import { checkSocialFeeds, deleteSocialFeed, saveSocialFeed } from "./actions";

type Platform = "YOUTUBE" | "TWITCH" | "RSS";
type Feed = { id?: string; platform: Platform; name: string; source: string; channelId: string; message: string; mentionRoleId: string | null; enabled: boolean; isLive?: boolean; lastCheckedAt?: string | null; lastError?: string | null };
const META: Record<Platform, { label: string; icon: string; source: string; placeholder: string; message: string; vars: string[] }> = {
  YOUTUBE: { label: "YouTube", icon: "▶️", source: "Kanal-ID", placeholder: "UCxxxxxxxxxxxxxxxxxxxxxx", message: "📺 **{author}** hat ein neues Video hochgeladen: **{title}**\n{url}", vars: ["title", "url", "author", "mention"] },
  TWITCH: { label: "Twitch", icon: "🟣", source: "Twitch-Name", placeholder: "maavimmodding", message: "🔴 **{author}** ist jetzt live: **{title}**\n{url}", vars: ["title", "url", "author", "game", "mention"] },
  RSS: { label: "RSS / Atom", icon: "📰", source: "Feed-Adresse", placeholder: "https://example.com/feed.xml", message: "📰 Neuer Beitrag: **{title}**\n{url}", vars: ["title", "url", "author", "mention"] },
};

export function SocialEditor({ initial, feeds, channels, roles, twitchConfigured }: { initial: ModuleConfig<"social">; feeds: Feed[]; channels: Channel[]; roles: DRole[]; twitchConfigured: boolean }) {
  const { cfg, set, save, pending: savePending, dirty } = useModuleConfig<ModuleConfig<"social">>("social", initial);
  const { run, pending } = useAction();
  const [edit, setEdit] = useState<Feed | null>(null);
  if (edit) return <FeedForm initial={edit} channels={channels} roles={roles} twitchConfigured={twitchConfigured} onClose={() => setEdit(null)} />;
  const newFeed = (platform: Platform): Feed => ({ platform, name: "", source: "", channelId: channels.find((c) => c.type === "text")?.id ?? "", message: META[platform].message, mentionRoleId: null, enabled: true });
  return (
    <div className="space-y-5">
      <Panel title="Feeds" actions={<div className="flex flex-wrap gap-2">
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => checkSocialFeeds({}))}><RefreshCw /> Jetzt prüfen</Button>
        {(Object.keys(META) as Platform[]).map((p) => <Button key={p} size="sm" variant="secondary" onClick={() => setEdit(newFeed(p))}><Plus /> {META[p].label}</Button>)}
      </div>}>
        {feeds.length === 0 ? <EmptyState title="Noch keine Feeds" description="Füge einen YouTube-Kanal, Twitch-Stream oder RSS-Feed hinzu." /> : (
          <ul className="divide-y">
            {feeds.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {META[f.platform].icon} {f.name} <Pill>{META[f.platform].label}</Pill>
                    {!f.enabled && <Pill>pausiert</Pill>} {f.isLive && <Pill tone="danger">LIVE</Pill>}
                    {f.lastError ? <Pill tone="warning">Fehler</Pill> : f.lastCheckedAt ? <Pill tone="success">ok</Pill> : <Pill>noch nicht geprüft</Pill>}
                  </div>
                  <div className="truncate text-xs text-muted-foreground">{f.source}{f.lastCheckedAt ? ` · geprüft ${fmtRelative(new Date(f.lastCheckedAt))}` : ""}{f.lastError ? ` · ${f.lastError}` : ""}</div>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button size="icon-sm" variant="ghost" aria-label="Bearbeiten" onClick={() => setEdit(f)}><Pencil /></Button>
                  <ConfirmButton title={`Feed „${f.name}“ löschen?`} variant="ghost" size="icon-sm" pending={pending} onConfirm={() => run(() => deleteSocialFeed({ id: f.id! }))}><Trash2 /></ConfirmButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Einstellungen">
        <div className="max-w-xs"><NumberField label="Prüfen alle" suffix="Min." value={cfg.intervalMin} min={2} max={120} onChange={(v) => set({ intervalMin: v })} /></div>
        {!twitchConfigured && <p className="mt-3 text-xs text-muted-foreground">Twitch ist noch nicht eingerichtet: Dafür werden <code>TWITCH_CLIENT_ID</code> und <code>TWITCH_CLIENT_SECRET</code> in der <code>.env</code> benötigt (kostenlos unter dev.twitch.tv → Applications). YouTube und RSS funktionieren ohne Zugangsdaten.</p>}
        <SaveBar onSave={save} pending={savePending} dirty={dirty} />
      </Panel>
    </div>
  );
}

function FeedForm({ initial, channels, roles, twitchConfigured, onClose }: { initial: Feed; channels: Channel[]; roles: DRole[]; twitchConfigured: boolean; onClose: () => void }) {
  const { run, pending } = useAction();
  const [f, setF] = useState<Feed>(initial);
  const m = META[f.platform];
  return (
    <Panel title={initial.id ? `${m.label}-Feed bearbeiten` : `Neuer ${m.label}-Feed`}>
      <div className="space-y-4">
        {f.platform === "TWITCH" && !twitchConfigured && <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm">Twitch-Zugangsdaten fehlen noch (<code>TWITCH_CLIENT_ID</code>, <code>TWITCH_CLIENT_SECRET</code> in der <code>.env</code>). Der Feed wird gespeichert, aber erst danach geprüft.</p>}
        <div className="grid gap-4 sm:grid-cols-[160px_1fr_1fr]">
          <FormRow label="Plattform">
            <NativeSelect value={f.platform} onChange={(e) => { const p = e.target.value as Platform; setF({ ...f, platform: p, message: f.message === META[f.platform].message ? META[p].message : f.message }); }}>
              {(Object.keys(META) as Platform[]).map((p) => <option key={p} value={p}>{META[p].label}</option>)}
            </NativeSelect>
          </FormRow>
          <FormRow label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={60} placeholder="z. B. Maavim Modding YouTube" /></FormRow>
          <FormRow label={m.source}><Input value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} maxLength={500} placeholder={m.placeholder} /></FormRow>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormRow label="Discord-Kanal"><ChannelSelect value={f.channelId || null} onChange={(v) => setF({ ...f, channelId: v ?? "" })} channels={channels} /></FormRow>
          <FormRow label="Rolle erwähnen ({mention})"><RoleSelect value={f.mentionRoleId} onChange={(v) => setF({ ...f, mentionRoleId: v })} roles={roles} /></FormRow>
        </div>
        <TemplateField label="Nachricht" value={f.message} onChange={(v) => setF({ ...f, message: v })} vars={m.vars} max={1000} />
        <ToggleRow label="Feed aktiv" checked={f.enabled} onChange={(v) => setF({ ...f, enabled: v })} />
        <div className="flex gap-2">
          <Button disabled={pending} onClick={() => run(() => saveSocialFeed({ ...f, id: initial.id }), { onSuccess: onClose })}>Speichern</Button>
          <Button variant="ghost" onClick={onClose}>Abbrechen</Button>
        </div>
      </div>
    </Panel>
  );
}
