"use client";

import { useState } from "react";
import { Link2, Pencil, Plus, RefreshCw, Trash2, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmButton, FormRow, NativeSelect } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { EmptyState, Panel, Pill } from "@/components/common/page";
import { fmtRelative } from "@/lib/format";
import type { ModuleConfig } from "@/lib/bot/modules";
import { isExternalFeed, isTokenPlatform, SOCIAL_PLATFORMS, type SocialPlatform } from "@/lib/bot/social-platforms";
import { ChannelSelect, NumberField, RoleSelect, SaveBar, TemplateField, ToggleRow, useModuleConfig, type Channel, type DRole } from "../ui";
import { checkSocialFeeds, deleteSocialFeed, saveSocialFeed } from "./actions";

type Feed = {
  id?: string; platform: SocialPlatform; name: string; source: string; channelId: string; message: string; mentionRoleId: string | null; enabled: boolean;
  isLive?: boolean; lastCheckedAt?: string | null; lastError?: string | null; connected?: boolean; accountName?: string | null;
};
type Ctx = { twitchConfigured: boolean; tiktokConfigured: boolean; tiktokRedirect: string };

const META: Record<SocialPlatform, { label: string; icon: string; source: string; placeholder: string; message: string; vars: string[] }> = {
  YOUTUBE: { label: "YouTube", icon: "▶️", source: "Kanal-ID", placeholder: "UCxxxxxxxxxxxxxxxxxxxxxx", message: "📺 **{author}** hat ein neues Video hochgeladen: **{title}**\n{url}", vars: ["title", "url", "author", "mention"] },
  TWITCH: { label: "Twitch", icon: "🟣", source: "Twitch-Name", placeholder: "maavimmodding", message: "🔴 **{author}** ist jetzt live: **{title}**\n{url}", vars: ["title", "url", "author", "game", "mention"] },
  RSS: { label: "RSS / Atom", icon: "📰", source: "Feed-Adresse", placeholder: "https://example.com/feed.xml", message: "📰 Neuer Beitrag: **{title}**\n{url}", vars: ["title", "url", "author", "mention"] },
  INSTAGRAM: { label: "Instagram", icon: "📸", source: "Instagram-Name oder Feed-URL", placeholder: "maavimmodding", message: "📸 **{author}** hat einen neuen Instagram-Beitrag geteilt: **{title}**\n{url}", vars: ["title", "url", "author", "mention"] },
  TIKTOK: { label: "TikTok", icon: "🎵", source: "TikTok-Name oder Feed-URL", placeholder: "@maavimmodding", message: "🎵 **{author}** hat ein neues TikTok gepostet: **{title}**\n{url}", vars: ["title", "url", "author", "mention"] },
};

const TIKTOK_RESULT: Record<string, { tone: "success" | "warning"; text: string }> = {
  connected: { tone: "success", text: "TikTok-Konto verbunden. Der erste Abruf merkt sich den aktuellen Stand, gepostet wird ab dem nächsten neuen Video." },
  denied: { tone: "warning", text: "Die Verbindung mit TikTok wurde abgebrochen." },
  failed: { tone: "warning", text: "Die Verbindung mit TikTok ist fehlgeschlagen. Details stehen im Systemprotokoll." },
  not_configured: { tone: "warning", text: "TikTok ist noch nicht eingerichtet (TIKTOK_CLIENT_KEY und TIKTOK_CLIENT_SECRET fehlen in der .env)." },
};

/** Braucht der Feed eine Verbindung/einen Schlüssel (statt einer externen Feed-URL)? */
const needsToken = (f: Pick<Feed, "platform" | "source">) => isTokenPlatform(f.platform) && !isExternalFeed(f.platform, f.source);

function ConnectionPill({ f }: { f: Feed }) {
  if (!needsToken(f)) return isTokenPlatform(f.platform) ? <Pill>Feed-URL</Pill> : null;
  return f.connected ? <Pill tone="success">verbunden{f.accountName ? `: ${f.accountName}` : ""}</Pill> : <Pill tone="warning">nicht verbunden</Pill>;
}

export function SocialEditor({ initial, feeds, channels, roles, tiktokResult, ...ctx }: { initial: ModuleConfig<"social">; feeds: Feed[]; channels: Channel[]; roles: DRole[]; tiktokResult: string | null } & Ctx) {
  const { cfg, set, save, pending: savePending, dirty, publish, publishing, publishHint } = useModuleConfig<ModuleConfig<"social">>("social", initial);
  const { run, pending } = useAction();
  const [edit, setEdit] = useState<Feed | null>(null);
  if (edit) return <FeedForm initial={edit} channels={channels} roles={roles} ctx={ctx} onClose={() => setEdit(null)} />;
  const newFeed = (platform: SocialPlatform): Feed => ({ platform, name: "", source: "", channelId: channels.find((c) => c.type === "text")?.id ?? "", message: META[platform].message, mentionRoleId: null, enabled: true });
  const result = tiktokResult ? TIKTOK_RESULT[tiktokResult] : null;
  return (
    <div className="space-y-5">
      {result && <p className={result.tone === "success" ? "rounded-lg border border-success/40 bg-success/10 px-3 py-2 text-sm" : "rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm"}>{result.text}</p>}
      <Panel title="Feeds" actions={<div className="flex flex-wrap gap-2">
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => checkSocialFeeds({}))}><RefreshCw /> Jetzt prüfen</Button>
        {SOCIAL_PLATFORMS.map((p) => <Button key={p} size="sm" variant="secondary" onClick={() => setEdit(newFeed(p))}><Plus /> {META[p].label}</Button>)}
      </div>}>
        {feeds.length === 0 ? <EmptyState title="Noch keine Feeds" description="Füge einen YouTube-Kanal, Twitch-Stream, Instagram- oder TikTok-Konto oder einen RSS-Feed hinzu." /> : (
          <ul className="divide-y">
            {feeds.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {META[f.platform].icon} {f.name} <Pill>{META[f.platform].label}</Pill> <ConnectionPill f={f} />
                    {!f.enabled && <Pill>pausiert</Pill>} {f.isLive && <Pill tone="danger">LIVE</Pill>}
                    {f.lastError ? <Pill tone="warning">Fehler</Pill> : f.lastCheckedAt ? <Pill tone="success">ok</Pill> : <Pill>noch nicht geprüft</Pill>}
                  </div>
                  <div className="truncate text-xs text-muted-foreground">{f.source}{f.lastCheckedAt ? ` · geprüft ${fmtRelative(new Date(f.lastCheckedAt))}` : ""}{f.lastError ? ` · ${f.lastError}` : ""}</div>
                </div>
                <div className="flex shrink-0 gap-1">
                  {f.platform === "TIKTOK" && needsToken(f) && ctx.tiktokConfigured && (
                    <Button asChild size="sm" variant={f.connected ? "ghost" : "secondary"}><a href={`/api/social/tiktok?feed=${encodeURIComponent(f.id!)}`}><Link2 /> {f.connected ? "Neu verbinden" : "Mit TikTok verbinden"}</a></Button>
                  )}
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
        <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
          <li>YouTube und RSS funktionieren ohne Zugangsdaten.</li>
          {!ctx.twitchConfigured && <li>Twitch braucht <code>TWITCH_CLIENT_ID</code> und <code>TWITCH_CLIENT_SECRET</code> in der <code>.env</code> (kostenlos unter dev.twitch.tv → Applications).</li>}
          <li>Instagram: Zugangsschlüssel aus der Meta-App (Instagram API mit Instagram-Login) im Feed eintragen. Er wird verschlüsselt gespeichert und automatisch erneuert. Alternativ eine Feed-URL, z. B. von rss.app.</li>
          <li>TikTok: {ctx.tiktokConfigured ? "Feed speichern und dann „Mit TikTok verbinden“." : <>braucht <code>TIKTOK_CLIENT_KEY</code> und <code>TIKTOK_CLIENT_SECRET</code> in der <code>.env</code> (developers.tiktok.com, Produkt „Login Kit“ + „Display API“).</>} Redirect-URI: <code>{ctx.tiktokRedirect}</code>. Alternativ eine Feed-URL.</li>
        </ul>
        <SaveBar onSave={save} pending={savePending} dirty={dirty} onPublish={publish} publishing={publishing} hint={publishHint} />
      </Panel>
    </div>
  );
}

function FeedForm({ initial, channels, roles, ctx, onClose }: { initial: Feed; channels: Channel[]; roles: DRole[]; ctx: Ctx; onClose: () => void }) {
  const { run, pending } = useAction();
  const [f, setF] = useState<Feed>(initial);
  const [token, setToken] = useState("");
  const [clearToken, setClearToken] = useState(false);
  const m = META[f.platform];
  const viaApi = needsToken(f);
  const hasConnection = !!initial.connected && initial.platform === f.platform && !clearToken;
  return (
    <Panel title={initial.id ? `${m.label}-Feed bearbeiten` : `Neuer ${m.label}-Feed`}>
      <div className="space-y-4">
        {f.platform === "TWITCH" && !ctx.twitchConfigured && <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm">Twitch-Zugangsdaten fehlen noch (<code>TWITCH_CLIENT_ID</code>, <code>TWITCH_CLIENT_SECRET</code> in der <code>.env</code>). Der Feed wird gespeichert, aber erst danach geprüft.</p>}
        {f.platform === "TIKTOK" && viaApi && !ctx.tiktokConfigured && <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm">TikTok ist noch nicht eingerichtet (<code>TIKTOK_CLIENT_KEY</code>, <code>TIKTOK_CLIENT_SECRET</code> in der <code>.env</code>). Du kannst stattdessen eine Feed-URL eintragen.</p>}
        <div className="grid gap-4 sm:grid-cols-[160px_1fr_1fr]">
          <FormRow label="Plattform">
            <NativeSelect value={f.platform} onChange={(e) => { const p = e.target.value as SocialPlatform; setF({ ...f, platform: p, message: f.message === META[f.platform].message ? META[p].message : f.message }); }}>
              {SOCIAL_PLATFORMS.map((p) => <option key={p} value={p}>{META[p].label}</option>)}
            </NativeSelect>
          </FormRow>
          <FormRow label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={60} placeholder={`z. B. Maavim Modding ${m.label}`} /></FormRow>
          <FormRow label={m.source}><Input value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} maxLength={500} placeholder={m.placeholder} /></FormRow>
        </div>
        {f.platform === "INSTAGRAM" && viaApi && (
          <FormRow label="Instagram-Zugangsschlüssel" hint={hasConnection ? "Ein Schlüssel ist hinterlegt. Nur ausfüllen, um ihn zu ersetzen." : "Aus der Meta-App: Instagram API mit Instagram-Login → Zugangsschlüssel erstellen. Wird verschlüsselt gespeichert und nie wieder angezeigt."}>
            <Input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} maxLength={1000} placeholder={hasConnection ? "•••••••• (hinterlegt)" : "IGAA…"} />
          </FormRow>
        )}
        {f.platform === "TIKTOK" && viaApi && (
          <p className="text-sm text-muted-foreground">{hasConnection ? `Verbunden${initial.accountName ? ` mit „${initial.accountName}“` : ""}.` : "Nach dem Speichern in der Liste auf „Mit TikTok verbinden“ klicken."}</p>
        )}
        {isTokenPlatform(f.platform) && viaApi && initial.connected && (
          <ToggleRow label="Verbindung trennen (gespeicherten Schlüssel löschen)" checked={clearToken} onChange={setClearToken} />
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormRow label="Discord-Kanal"><ChannelSelect value={f.channelId || null} onChange={(v) => setF({ ...f, channelId: v ?? "" })} channels={channels} /></FormRow>
          <FormRow label="Rolle erwähnen ({mention})"><RoleSelect value={f.mentionRoleId} onChange={(v) => setF({ ...f, mentionRoleId: v })} roles={roles} /></FormRow>
        </div>
        <TemplateField label="Nachricht" value={f.message} onChange={(v) => setF({ ...f, message: v })} vars={m.vars} max={1000} />
        <ToggleRow label="Feed aktiv" checked={f.enabled} onChange={(v) => setF({ ...f, enabled: v })} />
        <div className="flex gap-2">
          <Button disabled={pending} onClick={() => run(() => saveSocialFeed({
            id: initial.id, platform: f.platform, name: f.name, source: f.source, channelId: f.channelId, message: f.message, mentionRoleId: f.mentionRoleId, enabled: f.enabled,
            ...(token ? { accessToken: token } : {}), ...(clearToken ? { clearToken: true } : {}),
          }), { onSuccess: onClose })}>Speichern</Button>
          <Button variant="ghost" onClick={onClose}>Abbrechen</Button>
          {clearToken && <span className="flex items-center gap-1 text-xs text-warning"><Unlink className="size-3.5" /> Die Verbindung wird beim Speichern entfernt.</span>}
        </div>
      </div>
    </Panel>
  );
}
