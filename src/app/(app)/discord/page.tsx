import { nowMs } from "@/lib/time";
import { t } from "@/lib/i18n";
import type { Metadata } from "next";
import Link from "next/link";
import { Bot, Hash, Inbox, RefreshCw, Server, Shield } from "lucide-react";
import { hasPerm, requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { PageHeader, Panel, Pill, StatCard, StatusPill } from "@/components/common/page";
import { LiveRefresh } from "@/components/shell/live-refresh";
import { fmtDateTime, fmtRelative } from "@/lib/format";
import { DiscordQuickActions } from "./discord-client";

export const metadata: Metadata = { title: "Discord" };
const QUEUE_LABEL: Record<string, string> = { get PENDING() { return t("Wartend"); }, get PROCESSING() { return t("In Arbeit"); }, get SENT() { return t("Erledigt"); }, get FAILED() { return t("Fehlgeschlagen"); }, get DEAD() { return t("Aufgegeben"); }, get SKIPPED() { return t("Übersprungen"); } };

export default async function DiscordPage() {
  const user = await requirePermission("discord.view");
  const [bot, cache, outbox, recent, ticketChannels] = await Promise.all([
    db.botStatus.findUnique({ where: { id: "bot" } }),
    loadGuildCache(),
    db.discordOutbox.groupBy({ by: ["status"], _count: true }),
    db.discordOutbox.findMany({ orderBy: { createdAt: "desc" }, take: 10 }),
    db.ticket.count({ where: { discordChannelId: { not: null }, status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } } }),
  ]);
  const online = !!bot?.lastHeartbeat && nowMs() - bot.lastHeartbeat.getTime() < 90_000;
  const s = cache.settings;
  const tokenSource = s?.botTokenEnc ? t("Dashboard (verschlüsselt)") : process.env.DISCORD_BOT_TOKEN ? t("Umgebungsvariable") : null;
  const checks = [
    { label: t("Bot-Token"), ok: !!tokenSource, hint: tokenSource ?? t("fehlt") },
    { label: t("Server-ID"), ok: !!cache.guildId, hint: cache.guildId ?? t("fehlt") },
    { label: t("Ticket-Kategorie"), ok: !!s?.ticketCategoryId, hint: s?.ticketCategoryId ? t("gesetzt") : t("fehlt") },
    { label: t("Ticketpanel"), ok: !!s?.panelMessageId, hint: s?.panelMessageId ? t("veröffentlicht") : t("nicht veröffentlicht") },
    { label: t("Bewerbungskanal"), ok: !!s?.applicationChannelId, hint: s?.applicationChannelId ? t("gesetzt") : t("fehlt") },
    { label: t("Support-Rollen"), ok: (s?.supportRoleIds.length ?? 0) > 0, hint: t("{0} Rollen", s?.supportRoleIds.length ?? 0) },
  ];

  return (
    <>
      <LiveRefresh intervalMs={30_000} />
      <PageHeader kicker="Integration" title="Discord" description={t("Status des Bots, Synchronisation und Einrichtung.")} actions={hasPerm(user, "bot.configure") && <DiscordQuickActions />} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Bot" value={online ? "Online" : "Offline"} tone={online ? "success" : "danger"} icon={Bot} hint={bot?.lastHeartbeat ? `Heartbeat ${fmtRelative(bot.lastHeartbeat)}` : t("Noch nie gestartet")} />
        <StatCard label={t("Latenz")} value={online && bot?.ping != null ? `${bot.ping} ms` : "—"} icon={RefreshCw} hint={bot?.botTag ?? undefined} />
        <StatCard label="Server" value={cache.guild?.name ?? "—"} icon={Server} hint={cache.guild?.memberCount ? t("{0} Mitglieder", cache.guild.memberCount) : undefined} />
        <StatCard label={t("Aktive Ticketkanäle")} value={ticketChannels} icon={Hash} href="/tickets?view=open" />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel title={t("Einrichtung")} description={t("Was der Bot für alle Funktionen benötigt")} actions={<Link href="/discord/settings" className="text-sm text-brand hover:underline">{t("Einstellungen")}</Link>}>
          <ul className="space-y-2.5">
            {checks.map((c) => (
              <li key={c.label} className="flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-2"><Shield className={c.ok ? "size-4 text-success" : "size-4 text-warning"} /> {c.label}</span>
                <Pill tone={c.ok ? "success" : "warning"}>{c.hint}</Pill>
              </li>
            ))}
          </ul>
          {bot?.lastError && <p className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">{t("Letzter Bot-Fehler:")} {bot.lastError}</p>}
          {!online && <p className="mt-4 text-xs text-muted-foreground">{t("Starte den Bot mit")} <code className="rounded bg-white/5 px-1">npm run bot</code> {t("(oder per Docker). Anleitung: docs/DISCORD_BOT_SETUP.md")}</p>}
        </Panel>
        <Panel title={t("Synchronisations-Aufträge")} description="Web → Discord (Outbox)" actions={<Link href="/discord/logs" className="text-sm text-brand hover:underline">{t("Alle anzeigen")}</Link>}>
          <div className="mb-4 grid grid-cols-3 gap-2 text-center">
            {(["PENDING", "SENT", "DEAD"] as const).map((st) => (
              <div key={st} className="rounded-lg border p-2"><div className="nx-num text-lg font-semibold">{outbox.find((o) => o.status === st)?._count ?? 0}</div><div className="text-[11px] text-muted-foreground">{QUEUE_LABEL[st]}</div></div>
            ))}
          </div>
          <ul className="space-y-2 text-sm">
            {recent.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2"><Inbox className="size-3.5 shrink-0 text-muted-foreground" /><span className="truncate font-mono text-xs">{o.type}</span></span>
                <span className="flex shrink-0 items-center gap-2"><StatusPill status={o.status} label={QUEUE_LABEL[o.status] ?? o.status} /><span className="text-xs text-muted-foreground" title={fmtDateTime(o.createdAt)}>{fmtRelative(o.createdAt)}</span></span>
              </li>
            ))}
            {!recent.length && <li className="text-muted-foreground">{t("Noch keine Aufträge.")}</li>}
          </ul>
        </Panel>
      </div>
    </>
  );
}
