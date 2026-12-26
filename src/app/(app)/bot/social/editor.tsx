"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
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
type Ctx = { twitchConfigured: boolean; tiktokConfigured: boolean; instagramConfigured: boolean };
type ConnectResult = { platform: "TikTok" | "Instagram"; code: string } | null;

const META: Record<SocialPlatform, { label: string; icon: string; source: string; placeholder: string; message: string; vars: string[] }> = {
  YOUTUBE: { label: "YouTube", icon: "▶️", get source() { return t("Kanal-ID"); }, placeholder: "UCxxxxxxxxxxxxxxxxxxxxxx", get message() { return t("📺 **{author}** hat ein neues Video hochgeladen: **{title}**\n{url}"); }, vars: ["title", "url", "author", "mention"] },
  TWITCH: { label: "Twitch", icon: "🟣", get source() { return t("Twitch-Name"); }, get placeholder() { return t("deinname"); }, get message() { return t("🔴 **{author}** ist jetzt live: **{title}**\n{url}"); }, vars: ["title", "url", "author", "game", "mention"] },
  RSS: { label: "RSS / Atom", icon: "📰", get source() { return t("Feed-Adresse"); }, placeholder: "https://example.com/feed.xml", get message() { return t("📰 Neuer Beitrag: **{title}**\n{url}"); }, vars: ["title", "url", "author", "mention"] },
  INSTAGRAM: { label: "Instagram", icon: "📸", get source() { return t("Instagram-Name oder Feed-URL"); }, get placeholder() { return t("deinname"); }, get message() { return t("📸 **{author}** hat einen neuen Instagram-Beitrag geteilt: **{title}**\n{url}"); }, vars: ["title", "url", "author", "mention"] },
  TIKTOK: { label: "TikTok", icon: "🎵", get source() { return t("TikTok-Name oder Feed-URL"); }, get placeholder() { return t("@deinname"); }, get message() { return t("🎵 **{author}** hat ein neues TikTok gepostet: **{title}**\n{url}"); }, vars: ["title", "url", "author", "mention"] },
};

function connectText(r: NonNullable<ConnectResult>): { tone: "success" | "warning"; text: string } | null {
  const p = r.platform;
  switch (r.code) {
    case "connected": return { tone: "success", text: t("{0}-Konto verbunden. Der erste Abruf merkt sich den aktuellen Stand, gepostet wird ab dem nächsten neuen Beitrag.", p) };
    case "denied": return { tone: "warning", text: t("Die Verbindung mit {0} wurde abgebrochen.", p) };
    case "failed": return { tone: "warning", text: t("Die Verbindung mit {0} ist fehlgeschlagen. Details stehen im Systemprotokoll.", p) };
    case "not_configured": return { tone: "warning", text: t("{0} ist noch nicht freigegeben – das QwickDesk-Team richtet den Zugang zentral ein.", p) };
    default: return null;
  }
}

const CONNECT: Partial<Record<SocialPlatform, { label: string; path: string; ready: keyof Ctx }>> = {
  INSTAGRAM: { label: "Instagram", path: "/api/social/instagram", ready: "instagramConfigured" },
  TIKTOK: { label: "TikTok", path: "/api/social/tiktok", ready: "tiktokConfigured" },
};

/** Braucht der Feed eine Verbindung/einen Schlüssel (statt einer externen Feed-URL)? */
const needsToken = (f: Pick<Feed, "platform" | "source">) => isTokenPlatform(f.platform) && !isExternalFeed(f.platform, f.source);

function ConnectionPill({ f }: { f: Feed }) {
  if (!needsToken(f)) return isTokenPlatform(f.platform) ? <Pill>Feed-URL</Pill> : null;
  return f.connected ? <Pill tone="success">{t("verbunden")}{f.accountName ? `: ${f.accountName}` : ""}</Pill> : <Pill tone="warning">{t("nicht verbunden")}</Pill>;
}

export function SocialEditor({ initial, feeds, channels, roles, connectResult, ...ctx }: { initial: ModuleConfig<"social">; feeds: Feed[]; channels: Channel[]; roles: DRole[]; connectResult: ConnectResult } & Ctx) {
  const { cfg, set, save, pending: savePending, dirty, publish, publishing, publishHint } = useModuleConfig<ModuleConfig<"social">>("social", initial);
  const { run, pending } = useAction();
  const [edit, setEdit] = useState<Feed | null>(null);
  if (edit) return <FeedForm initial={edit} channels={channels} roles={roles} ctx={ctx} onClose={() => setEdit(null)} />;
  const newFeed = (platform: SocialPlatform): Feed => ({ platform, name: "", source: "", channelId: channels.find((c) => c.type === "text")?.id ?? "", message: META[platform].message, mentionRoleId: null, enabled: true });
  const result = connectResult ? connectText(connectResult) : null;
  return (
    <div className="space-y-5">
      {result && <p className={result.tone === "success" ? "rounded-lg border border-success/40 bg-success/10 px-3 py-2 text-sm" : "rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm"}>{result.text}</p>}
      <Panel title="Feeds" actions={<div className="flex flex-wrap gap-2">
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => checkSocialFeeds({}))}><RefreshCw /> {t("Jetzt prüfen")}</Button>
        {SOCIAL_PLATFORMS.map((p) => <Button key={p} size="sm" variant="secondary" onClick={() => setEdit(newFeed(p))}><Plus /> {META[p].label}</Button>)}
      </div>}>
        {feeds.length === 0 ? <EmptyState title={t("Noch keine Feeds")} description={t("Füge einen YouTube-Kanal, Twitch-Stream, Instagram- oder TikTok-Konto oder einen RSS-Feed hinzu.")} /> : (
          <ul className="divide-y">
            {feeds.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {META[f.platform].icon} {f.name} <Pill>{META[f.platform].label}</Pill> <ConnectionPill f={f} />
                    {!f.enabled && <Pill>{t("pausiert")}</Pill>} {f.isLive && <Pill tone="danger">LIVE</Pill>}
                    {f.lastError ? <Pill tone="warning">{t("Fehler")}</Pill> : f.lastCheckedAt ? <Pill tone="success">ok</Pill> : <Pill>{t("noch nicht geprüft")}</Pill>}
                  </div>
                  <div className="truncate text-xs text-muted-foreground">{f.source}{f.lastCheckedAt ? t(" · geprüft {0}", fmtRelative(new Date(f.lastCheckedAt))) : ""}{f.lastError ? ` · ${f.lastError}` : ""}</div>
                </div>
                <div className="flex shrink-0 gap-1">
                  {CONNECT[f.platform] && needsToken(f) && (ctx[CONNECT[f.platform]!.ready] ? (
                    <Button asChild size="sm" variant={f.connected ? "ghost" : "secondary"}><a href={`${CONNECT[f.platform]!.path}?feed=${encodeURIComponent(f.id!)}`}><Link2 /> {f.connected ? t("Neu verbinden") : t("Mit {0} verbinden", CONNECT[f.platform]!.label)}</a></Button>
                  ) : (
                    <Button size="sm" variant="ghost" disabled title={t("Das QwickDesk-Team richtet diese Plattform gerade ein")}><Link2 /> {CONNECT[f.platform]!.label} {t("folgt")}</Button>
                  ))}
                  <Button size="icon-sm" variant="ghost" aria-label={t("Bearbeiten")} onClick={() => setEdit(f)}><Pencil /></Button>
                  <ConfirmButton title={t("Feed „{0}“ löschen?", f.name)} variant="ghost" size="icon-sm" pending={pending} onConfirm={() => run(() => deleteSocialFeed({ id: f.id! }))}><Trash2 /></ConfirmButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title={t("Einstellungen")}>
        <div className="max-w-xs"><NumberField label={t("Prüfen alle")} suffix={t("Min.")} value={cfg.intervalMin} min={2} max={120} onChange={(v) => set({ intervalMin: v })} /></div>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
          <li>{t("YouTube und RSS: nur Kanal-ID bzw. Feed-Adresse eintragen – keine Zugangsdaten nötig.")}</li>
          <li>{t("Twitch: nur den Kanalnamen eintragen.")}{!ctx.twitchConfigured && t(" (Wird gerade vom QwickDesk-Team freigeschaltet – Feeds werden gespeichert und danach automatisch geprüft.)")}</li>
          <li>{t("Instagram: Feed mit dem Instagram-Namen speichern, dann „Mit Instagram verbinden“ (nur Business- oder Creator-Konten).")}{!ctx.instagramConfigured && t(" Noch in Vorbereitung.")} {t("Alternativ eine Feed-URL, z. B. von rss.app.")}</li>
          <li>{t("TikTok: Feed mit dem TikTok-Namen speichern, dann „Mit TikTok verbinden“.")}{!ctx.tiktokConfigured && t(" Noch in Vorbereitung.")} {t("Alternativ eine Feed-URL.")}</li>
          <li>{t("Verbindungen werden verschlüsselt gespeichert und automatisch erneuert.")}</li>
        </ul>
        <SaveBar onSave={save} pending={savePending} dirty={dirty} onPublish={publish} publishing={publishing} hint={publishHint} />
      </Panel>
    </div>
  );
}

function FeedForm({ initial, channels, roles, ctx, onClose }: { initial: Feed; channels: Channel[]; roles: DRole[]; ctx: Ctx; onClose: () => void }) {
  const { run, pending } = useAction();
  const [f, setF] = useState<Feed>(initial);
  const [clearToken, setClearToken] = useState(false);
  const m = META[f.platform];
  const viaApi = needsToken(f);
  const hasConnection = !!initial.connected && initial.platform === f.platform && !clearToken;
  return (
    <Panel title={initial.id ? t("{0}-Feed bearbeiten", m.label) : t("Neuer {0}-Feed", m.label)}>
      <div className="space-y-4">
        {f.platform === "TWITCH" && !ctx.twitchConfigured && <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm">{t("Twitch wird gerade vom QwickDesk-Team freigeschaltet. Der Feed wird gespeichert und danach automatisch geprüft.")}</p>}
        {CONNECT[f.platform] && viaApi && !ctx[CONNECT[f.platform]!.ready] && <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm">{t("Die Verbindung mit")} {m.label} {t("ist noch in Vorbereitung. Du kannst stattdessen eine Feed-URL (z. B. von rss.app) eintragen.")}</p>}
        <div className="grid gap-4 sm:grid-cols-[160px_1fr_1fr]">
          <FormRow label={t("Plattform")}>
            <NativeSelect value={f.platform} onChange={(e) => { const p = e.target.value as SocialPlatform; setF({ ...f, platform: p, message: f.message === META[f.platform].message ? META[p].message : f.message }); }}>
              {SOCIAL_PLATFORMS.map((p) => <option key={p} value={p}>{META[p].label}</option>)}
            </NativeSelect>
          </FormRow>
          <FormRow label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={60} placeholder={t("z. B. Mein Server {0}", m.label)} /></FormRow>
          <FormRow label={m.source}><Input value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} maxLength={500} placeholder={m.placeholder} /></FormRow>
        </div>
        {CONNECT[f.platform] && viaApi && (
          <p className="text-sm text-muted-foreground">{hasConnection ? t("Verbunden{0}.", initial.accountName ? t(" mit „{0}“", initial.accountName) : "") : t("Nach dem Speichern in der Liste auf „Mit {0} verbinden“ klicken.", m.label)}</p>
        )}
        {isTokenPlatform(f.platform) && viaApi && initial.connected && (
          <ToggleRow label={t("Verbindung trennen (gespeicherten Schlüssel löschen)")} checked={clearToken} onChange={setClearToken} />
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormRow label={t("Discord-Kanal")}><ChannelSelect value={f.channelId || null} onChange={(v) => setF({ ...f, channelId: v ?? "" })} channels={channels} /></FormRow>
          <FormRow label={t("Rolle erwähnen ({mention})")}><RoleSelect value={f.mentionRoleId} onChange={(v) => setF({ ...f, mentionRoleId: v })} roles={roles} /></FormRow>
        </div>
        <TemplateField label={t("Nachricht")} value={f.message} onChange={(v) => setF({ ...f, message: v })} vars={m.vars} max={1000} />
        <ToggleRow label={t("Feed aktiv")} checked={f.enabled} onChange={(v) => setF({ ...f, enabled: v })} />
        <div className="flex gap-2">
          <Button disabled={pending} onClick={() => run(() => saveSocialFeed({
            id: initial.id, platform: f.platform, name: f.name, source: f.source, channelId: f.channelId, message: f.message, mentionRoleId: f.mentionRoleId, enabled: f.enabled,
            ...(clearToken ? { clearToken: true } : {}),
          }), { onSuccess: onClose })}>{t("Speichern")}</Button>
          <Button variant="ghost" onClick={onClose}>{t("Abbrechen")}</Button>
          {clearToken && <span className="flex items-center gap-1 text-xs text-warning"><Unlink className="size-3.5" /> {t("Die Verbindung wird beim Speichern entfernt.")}</span>}
        </div>
      </div>
    </Panel>
  );
}
