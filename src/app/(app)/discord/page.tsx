import { nowMs } from "@/lib/time";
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
const QUEUE_LABEL: Record<string, string> = { PENDING: "Wartend", PROCESSING: "In Arbeit", SENT: "Erledigt", FAILED: "Fehlgeschlagen", DEAD: "Aufgegeben", SKIPPED: "Übersprungen" };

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
  const tokenSource = s?.botTokenEnc ? "Dashboard (verschlüsselt)" : process.env.DISCORD_BOT_TOKEN ? "Umgebungsvariable" : null;
  const checks = [
    { label: "Bot-Token", ok: !!tokenSource, hint: tokenSource ?? "fehlt" },
    { label: "Server-ID", ok: !!cache.guildId, hint: cache.guildId ?? "fehlt" },
    { label: "Ticket-Kategorie", ok: !!s?.ticketCategoryId, hint: s?.ticketCategoryId ? "gesetzt" : "fehlt" },
    { label: "Ticketpanel", ok: !!s?.panelMessageId, hint: s?.panelMessageId ? "veröffentlicht" : "nicht veröffentlicht" },
    { label: "Bewerbungskanal", ok: !!s?.applicationChannelId, hint: s?.applicationChannelId ? "gesetzt" : "fehlt" },
    { label: "Support-Rollen", ok: (s?.supportRoleIds.length ?? 0) > 0, hint: `${s?.supportRoleIds.length ?? 0} Rollen` },
  ];

  return (
    <>
      <LiveRefresh intervalMs={30_000} />
      <PageHeader kicker="Integration" title="Discord" description="Status des Bots, Synchronisation und Einrichtung." actions={hasPerm(user, "discord.manage") && <DiscordQuickActions />} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Bot" value={online ? "Online" : "Offline"} tone={online ? "success" : "danger"} icon={Bot} hint={bot?.lastHeartbeat ? `Heartbeat ${fmtRelative(bot.lastHeartbeat)}` : "Noch nie gestartet"} />
        <StatCard label="Latenz" value={online && bot?.ping != null ? `${bot.ping} ms` : "—"} icon={RefreshCw} hint={bot?.botTag ?? undefined} />
        <StatCard label="Server" value={cache.guild?.name ?? "—"} icon={Server} hint={cache.guild?.memberCount ? `${cache.guild.memberCount} Mitglieder` : undefined} />
        <StatCard label="Aktive Ticketkanäle" value={ticketChannels} icon={Hash} href="/tickets?view=open" />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel title="Einrichtung" description="Was der Bot für alle Funktionen benötigt" actions={<Link href="/discord/settings" className="text-sm text-brand hover:underline">Einstellungen</Link>}>
          <ul className="space-y-2.5">
            {checks.map((c) => (
              <li key={c.label} className="flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-2"><Shield className={c.ok ? "size-4 text-success" : "size-4 text-warning"} /> {c.label}</span>
                <Pill tone={c.ok ? "success" : "warning"}>{c.hint}</Pill>
              </li>
            ))}
          </ul>
          {bot?.lastError && <p className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">Letzter Bot-Fehler: {bot.lastError}</p>}
          {!online && <p className="mt-4 text-xs text-muted-foreground">Starte den Bot mit <code className="rounded bg-white/5 px-1">npm run bot</code> (oder per Docker). Anleitung: docs/DISCORD_BOT_SETUP.md</p>}
        </Panel>
        <Panel title="Synchronisations-Aufträge" description="Web → Discord (Outbox)" actions={<Link href="/discord/logs" className="text-sm text-brand hover:underline">Alle anzeigen</Link>}>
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
            {!recent.length && <li className="text-muted-foreground">Noch keine Aufträge.</li>}
          </ul>
        </Panel>
      </div>
    </>
  );
}
