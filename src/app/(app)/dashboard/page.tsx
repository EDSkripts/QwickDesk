import type { Metadata } from "next";
import Link from "next/link";
import { addDays } from "date-fns";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import {
  Activity, Bot, CalendarClock, CheckSquare, ClipboardList, Database, Inbox, Lightbulb, Plane, Send, Star, UserCheck, Users,
} from "lucide-react";
import { fmtAvg } from "@/lib/reviews";
import { requirePermission, hasPerm } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { absentToday, dailyCounts, eventsInRange } from "@/lib/server/queries";
import { EmptyState, PageHeader, Panel, Pill, StatCard, StatusPill } from "@/components/common/page";
import { BarsChart, DonutChart } from "@/components/common/charts";
import { UserAvatar } from "@/components/common/user-avatar";
import { LABELS, displayName, ticketName, fmtRelative, fmtTime, ticketNo } from "@/lib/format";

export const metadata: Metadata = { title: "Übersicht" };

const SEVERITY_DOT: Record<string, string> = { INFO: "bg-brand", SUCCESS: "bg-success", WARNING: "bg-warning", ERROR: "bg-destructive", SECURITY: "bg-violet-400" };

export default async function DashboardPage() {
  const user = await requirePermission("dashboard.view");
  const canTickets = hasPerm(user, "tickets.view");
  const canApps = hasPerm(user, "applications.view");
  const canCommunity = hasPerm(user, "bot.configure") || hasPerm(user, "bot.moderate");
  const now = new Date();
  const [openSuggestions, reviewAgg] = canCommunity
    ? await Promise.all([
        db.suggestion.count({ where: { status: { in: ["OPEN", "REVIEW"] } } }),
        db.review.aggregate({ where: { hidden: false }, _avg: { rating: true }, _count: true }),
      ])
    : [0, null];

  const [
    teamSize, activeMembers, absences, openTickets, myTickets, newApps, openTasks, myTasks, occurrences,
    activity, recentAudit, bot, queueStats, worker, ticketSeries, appByStatus, recentTickets,
  ] = await Promise.all([
    db.teamMember.count({ where: { status: { not: "LEFT" } } }),
    db.teamMember.count({ where: { status: "ACTIVE" } }),
    absentToday(),
    canTickets ? db.ticket.count({ where: { status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } } }) : 0,
    canTickets ? db.ticket.count({ where: { assigneeId: user.id, status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } } }) : 0,
    canApps ? db.application.count({ where: { status: "NEW", anonymizedAt: null } }) : 0,
    db.task.count({ where: { status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } } }),
    db.task.findMany({
      where: { assigneeId: user.id, status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } },
      orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { priority: "desc" }],
      take: 5,
    }),
    eventsInRange(user.id, now, addDays(now, 14)),
    db.systemEvent.findMany({ orderBy: { createdAt: "desc" }, take: 12, where: { type: { notIn: ["login", "logout"] } } }),
    hasPerm(user, "audit.view") ? db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 6, where: { action: { notIn: ["login", "logout"] } } }) : [],
    db.botStatus.findUnique({ where: { id: "bot" } }),
    db.webhookQueue.groupBy({ by: ["status"], _count: true }),
    db.setting.findUnique({ where: { key: "worker" } }),
    canTickets ? dailyCounts("Ticket", "createdAt", 14) : [],
    canApps ? db.application.groupBy({ by: ["status"], _count: true, where: { anonymizedAt: null } }) : [],
    canTickets
      ? db.ticket.findMany({
          where: { status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } },
          orderBy: [{ priority: "desc" }, { updatedAt: "desc" }],
          take: 5,
          include: { category: true, assignee: { select: { username: true, firstName: true, lastName: true } } },
        })
      : [],
  ]);

  const upcoming = occurrences.slice(0, 6);
  const meetings = occurrences.filter((o) => o.category === "MEETING" || o.category === "INTERNAL").length;
  const botOnline = !!bot?.online && !!bot.lastHeartbeat && now.getTime() - bot.lastHeartbeat.getTime() < 90_000;
  const workerBeat = (worker?.value as { lastHeartbeat?: string } | undefined)?.lastHeartbeat;
  const workerOnline = !!workerBeat && now.getTime() - new Date(workerBeat).getTime() < 120_000;
  const qCount = (s: string) => queueStats.find((q) => q.status === s)?._count ?? 0;
  const greeting = now.getHours() < 11 ? "Guten Morgen" : now.getHours() < 18 ? "Hallo" : "Guten Abend";

  return (
    <>
      <PageHeader
        kicker={format(now, "EEEE, d. MMMM yyyy", { locale: de })}
        title={`${greeting}, ${user.firstName ?? user.displayName}`}
        description="Der aktuelle Stand deines Teams auf einen Blick."
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-4">
        <StatCard label="Teamgröße" value={teamSize} icon={Users} hint={`${activeMembers} aktiv`} href="/team" />
        <StatCard label="Heute abwesend" value={absences.length} icon={Plane} tone={absences.length ? "warning" : "default"} href="/team/absences" />
        {canTickets && <StatCard label="Offene Tickets" value={openTickets} icon={Inbox} tone="brand" hint={`${myTickets} mir zugewiesen`} href="/tickets?view=open" />}
        {canApps && <StatCard label="Neue Bewerbungen" value={newApps} icon={ClipboardList} tone={newApps ? "brand" : "default"} href="/applications?status=NEW" />}
        {canCommunity && <StatCard label="Offene Vorschläge" value={openSuggestions} icon={Lightbulb} tone={openSuggestions ? "brand" : "default"} hint="warten auf eine Entscheidung" href="/community/suggestions" />}
        {canCommunity && <StatCard label="Bewertung" value={reviewAgg?._count ? `${fmtAvg(reviewAgg._avg.rating)} ★` : "—"} icon={Star} hint={`${reviewAgg?._count ?? 0} Bewertungen`} href="/community/reviews" />}
        <StatCard label="Offene Aufgaben" value={openTasks} icon={CheckSquare} hint={`${myTasks.length} bei dir`} href="/tasks" />
        <StatCard label="Termine (14 Tage)" value={occurrences.length} icon={CalendarClock} hint={`${meetings} Meetings & Besprechungen`} href="/calendar" />
        <StatCard label="Discord-Bot" value={<span className={botOnline ? "text-success" : "text-muted-foreground"}>{botOnline ? "Online" : "Offline"}</span>} icon={Bot} hint={bot?.lastHeartbeat ? `Signal ${fmtRelative(bot.lastHeartbeat)}` : "Noch nie verbunden"} href="/discord" />
        <StatCard label="Report-Queue" value={qCount("PENDING") + qCount("PROCESSING")} icon={Send} tone={qCount("DEAD") ? "danger" : "default"} hint={`${qCount("SENT")} gesendet · ${qCount("DEAD") + qCount("FAILED")} fehlerhaft`} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        {canTickets && (
          <Panel title="Ticketaufkommen" description="Neue Tickets der letzten 14 Tage" className="xl:col-span-2">
            <BarsChart
              data={ticketSeries.map((d) => ({ label: format(d.date, "dd.MM."), tickets: d.count }))}
              series={[{ key: "tickets", label: "Tickets" }]}
            />
          </Panel>
        )}
        {canApps && (
          <Panel title="Bewerbungen" description="Verteilung nach Status">
            <DonutChart
              height={170}
              data={(["NEW", "IN_REVIEW", "INTERVIEW", "ACCEPTED", "REJECTED", "ON_HOLD"] as const).map((s, i) => ({
                name: LABELS.applicationStatus[s],
                value: appByStatus.find((a) => a.status === s)?._count ?? 0,
                color: ["#e5e5e5", "#f5a524", "#a78bfa", "#2fc77a", "#f0525f", "#64748b"][i],
              }))}
            />
          </Panel>
        )}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Panel title="Kommende Termine" actions={<Link href="/calendar" className="text-xs text-muted-foreground hover:text-foreground">Kalender</Link>} bodyClassName="px-2 pb-3 pt-3">
          {upcoming.length === 0 ? (
            <EmptyState icon={CalendarClock} title="Keine Termine" description="In den nächsten 14 Tagen ist nichts geplant." />
          ) : (
            <ul>
              {upcoming.map((o) => (
                <li key={o.occurrenceKey}>
                  <Link href={`/calendar?date=${o.occurrenceStart.toISOString().slice(0, 10)}&event=${o.id}`} className="flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-white/[0.03]">
                    <div className="w-11 shrink-0 text-center">
                      <div className="text-[10.5px] uppercase text-muted-foreground">{format(o.occurrenceStart, "EEE", { locale: de })}</div>
                      <div className="nx-num text-lg font-semibold leading-tight">{format(o.occurrenceStart, "dd")}</div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm">{o.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {o.allDay ? "Ganztägig" : `${fmtTime(o.occurrenceStart)} – ${fmtTime(o.occurrenceEnd)}`} · {LABELS.eventCategory[o.category]}
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Meine Aufgaben" actions={<Link href="/tasks" className="text-xs text-muted-foreground hover:text-foreground">Board</Link>} bodyClassName="px-2 pb-3 pt-3">
          {myTasks.length === 0 ? (
            <EmptyState icon={CheckSquare} title="Alles erledigt" description="Dir sind aktuell keine offenen Aufgaben zugewiesen." />
          ) : (
            <ul>
              {myTasks.map((t) => (
                <li key={t.id}>
                  <Link href={`/tasks?task=${t.id}`} className="flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-white/[0.03]">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm">{t.title}</div>
                      <div className="text-xs text-muted-foreground">{t.dueAt ? `Fällig ${fmtRelative(t.dueAt)}` : "Ohne Deadline"} · {t.progress}%</div>
                    </div>
                    <StatusPill status={t.priority} label={LABELS.priority[t.priority]} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Heute abwesend" bodyClassName="px-2 pb-3 pt-3">
          {absences.length === 0 ? (
            <EmptyState icon={UserCheck} title="Alle an Bord" description="Heute ist niemand abwesend gemeldet." />
          ) : (
            <ul>
              {absences.map((a) => (
                <li key={a.id} className="flex items-center gap-3 px-3 py-2">
                  <UserAvatar userId={a.user.id} name={displayName(a.user)} hasAvatar={!!a.user.avatarPath} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm">{displayName(a.user)}</div>
                    <div className="text-xs text-muted-foreground">bis {format(a.endDate, "dd.MM.")}</div>
                  </div>
                  <Pill tone={a.type === "SICK" ? "danger" : "warning"}>{LABELS.absenceType[a.type]}</Pill>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        {canTickets && (
          <Panel title="Dringende Tickets" actions={<Link href="/tickets?view=open" className="text-xs text-muted-foreground hover:text-foreground">Alle</Link>} bodyClassName="px-2 pb-3 pt-3">
            {recentTickets.length === 0 ? (
              <EmptyState icon={Inbox} title="Keine offenen Tickets" />
            ) : (
              <ul>
                {recentTickets.map((t) => (
                  <li key={t.id}>
                    <Link href={`/tickets/${t.number}`} className="flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-white/[0.03]">
                      <span className="nx-num w-12 shrink-0 text-xs text-muted-foreground">{ticketNo(t.number)}</span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm">{t.subject}</div>
                        <div className="truncate text-xs text-muted-foreground">{t.category.label} · {t.assignee ? ticketName(t.assignee) : "Nicht zugewiesen"}</div>
                      </div>
                      <StatusPill status={t.priority} label={LABELS.priority[t.priority]} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        <Panel title="Aktivitäten" description="Chronologischer Feed wichtiger Änderungen" className={canTickets ? "" : "xl:col-span-2"} bodyClassName="px-5 pb-4 pt-3">
          {activity.length === 0 ? (
            <EmptyState icon={Activity} title="Noch keine Aktivität" />
          ) : (
            <ol className="relative space-y-4 before:absolute before:inset-y-1 before:left-[3px] before:w-px before:bg-border">
              {activity.map((e) => (
                <li key={e.id} className="relative pl-5">
                  <span className={`absolute left-0 top-1.5 size-[7px] rounded-full ring-4 ring-card ${SEVERITY_DOT[e.severity]}`} />
                  <p className="text-sm leading-snug">{e.summary}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {e.actorLabel} · {e.module} · {fmtRelative(e.createdAt)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel title="Systemstatus" bodyClassName="space-y-3 pt-3">
          <StatusRow icon={Database} label="Datenbank" ok detail="Verbunden" />
          <StatusRow icon={Bot} label="Discord-Bot" ok={botOnline} detail={botOnline ? `${bot?.botTag ?? "Bot"} · ${bot?.ping ?? "–"} ms` : bot?.lastError ?? "Nicht verbunden"} />
          <StatusRow icon={Activity} label="Hintergrund-Worker" ok={workerOnline} detail={workerOnline ? `aktiv · ${fmtRelative(workerBeat!)}` : "Nicht aktiv (npm run worker)"} />
          <StatusRow icon={Send} label="Report-Webhook" ok={!!process.env.DISCORD_WEBHOOK_URL} detail={process.env.DISCORD_WEBHOOK_URL ? "Konfiguriert" : "DISCORD_WEBHOOK_URL fehlt"} />
          {recentAudit.length > 0 && (
            <div className="border-t pt-3">
              <p className="mb-2 text-xs font-medium text-muted-foreground">Letzte Änderungen</p>
              <ul className="space-y-2">
                {recentAudit.map((a) => (
                  <li key={a.id} className="text-xs">
                    <span className="text-foreground/90">{a.summary}</span>
                    <span className="text-muted-foreground"> · {fmtRelative(a.createdAt)}</span>
                  </li>
                ))}
              </ul>
              <Link href="/audit" className="mt-3 inline-block text-xs text-muted-foreground hover:text-foreground">Zum Audit-Log →</Link>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}

function StatusRow({ icon: Icon, label, ok, detail }: { icon: typeof Bot; label: string; ok: boolean; detail: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid size-8 place-items-center rounded-lg border bg-secondary/50">
        <Icon className="size-4 text-muted-foreground" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm">{label}</div>
        <div className="truncate text-xs text-muted-foreground">{detail}</div>
      </div>
      <span className={`size-2 rounded-full ${ok ? "bg-success shadow-[0_0_0_3px_rgb(47_199_122/0.15)]" : "bg-muted-foreground/40"}`} />
    </div>
  );
}
