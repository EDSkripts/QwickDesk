import { trs } from "@/lib/i18n/stored";
import type { Metadata } from "next";
import { t as tt } from "@/lib/i18n";
import Link from "next/link";
import { addDays, endOfDay, format, isSameDay, startOfDay, startOfWeek } from "date-fns";
import { dfLocale, pat } from "@/lib/format";
import { ArrowUpRight, Lock, Ticket } from "lucide-react";
import { fmtAvg } from "@/lib/reviews";
import { requirePermission, hasPerm } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { absentToday, dailyCounts, eventsInRange } from "@/lib/server/queries";
import { Meter, MiniBars, Ring, Tile } from "@/components/common/tiles";
import { UserAvatar } from "@/components/common/user-avatar";
import { LABELS, displayName, ticketName, fmtRelative, fmtTime, ticketNo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { QuickAdd } from "../calendar/calendar-client";

export const metadata: Metadata = { get title() { return tt("Übersicht"); } };

const OPEN = ["OPEN", "IN_PROGRESS", "WAITING"] as const;

export default async function DashboardPage() {
  const user = await requirePermission("dashboard.view");
  const canTickets = hasPerm(user, "tickets.view");
  const canApps = hasPerm(user, "applications.view");
  const canCommunity = hasPerm(user, "bot.configure") || hasPerm(user, "bot.moderate");
  const canCreateEvents = hasPerm(user, "calendar.create");
  const now = new Date();
  const weekStart = startOfWeek(now, { weekStartsOn: 1 });

  const [
    teamSize, activeMembers, absences, openTickets, myTickets, waitingTickets, closedThisWeek, newApps, appByStatus,
    myTasks, occurrences, activity, bot, worker, ticketSeries, urgentTickets, openSuggestions, reviewAgg,
  ] = await Promise.all([
    db.teamMember.count({ where: { status: { not: "LEFT" } } }),
    db.teamMember.count({ where: { status: "ACTIVE" } }),
    absentToday(),
    canTickets ? db.ticket.count({ where: { status: { in: [...OPEN] } } }) : 0,
    canTickets ? db.ticket.count({ where: { assigneeId: user.id, status: { in: [...OPEN] } } }) : 0,
    canTickets ? db.ticket.count({ where: { status: "WAITING" } }) : 0,
    canTickets ? db.ticket.count({ where: { closedAt: { gte: weekStart } } }) : 0,
    canApps ? db.application.count({ where: { status: "NEW", anonymizedAt: null } }) : 0,
    canApps ? db.application.groupBy({ by: ["status"], _count: true, where: { anonymizedAt: null } }) : [],
    db.task.findMany({
      where: { assigneeId: user.id, status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } },
      orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { priority: "desc" }],
      take: 5,
    }),
    eventsInRange(user.id, startOfDay(now), addDays(startOfDay(now), 7)),
    db.systemEvent.findMany({ orderBy: { createdAt: "desc" }, take: 6, where: { type: { notIn: ["login", "logout"] } } }),
    db.botStatus.findUnique({ where: { id: "bot" } }),
    db.setting.findUnique({ where: { key: "worker" } }),
    canTickets ? dailyCounts("Ticket", "createdAt", 14) : [],
    canTickets
      ? db.ticket.findMany({
          where: { status: { in: [...OPEN] } },
          orderBy: [{ priority: "desc" }, { updatedAt: "desc" }],
          take: 4,
          include: { category: true, assignee: { select: { username: true, firstName: true, lastName: true } } },
        })
      : [],
    canCommunity ? db.suggestion.count({ where: { status: { in: ["OPEN", "REVIEW"] } } }) : 0,
    canCommunity ? db.review.aggregate({ where: { hidden: false }, _avg: { rating: true }, _count: true }) : null,
  ]);

  const today = occurrences.filter((o) => isSameDay(o.occurrenceStart, now) || (o.occurrenceStart < now && o.occurrenceEnd > now));
  const upcoming = occurrences.filter((o) => o.occurrenceStart >= endOfDay(now)).slice(0, 3);
  const botOnline = !!bot?.online && !!bot.lastHeartbeat && now.getTime() - bot.lastHeartbeat.getTime() < 90_000;
  const workerBeat = (worker?.value as { lastHeartbeat?: string } | undefined)?.lastHeartbeat;
  const workerOnline = !!workerBeat && now.getTime() - new Date(workerBeat).getTime() < 120_000;
  const greeting = now.getHours() < 11 ? tt("Guten Morgen") : now.getHours() < 18 ? tt("Hallo") : tt("Guten Abend");
  const weekRate = closedThisWeek + openTickets > 0 ? Math.round((closedThisWeek / (closedThisWeek + openTickets)) * 100) : 0;
  const appsTotal = appByStatus.reduce((n, a) => n + a._count, 0);
  const ticketsWeek = ticketSeries.slice(-7).reduce((n, d) => n + d.count, 0);

  return (
    <>
      <div className="mb-7 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mv-label mb-2">{format(now, pat("EEEE · d. MMMM yyyy"), { locale: dfLocale() })}</p>
          <h1 className="text-3xl font-semibold tracking-[-0.04em] sm:text-[40px]">{greeting}, {user.firstName ?? user.displayName}</h1>
        </div>
        <p className="text-sm text-muted-foreground">{tt("Der Stand deines Teams auf einen Blick.")}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-6 xl:grid-cols-12">
        {/* Große Kachel: offene Tickets mit Wochen-Ring */}
        {canTickets ? (
          <Tile label={tt("Offene Tickets")} href="/tickets?view=open" className="md:col-span-6 xl:col-span-5 xl:row-span-2">
            <div className="flex flex-1 items-center justify-between gap-6">
              <div>
                <div className="mv-num mv-accent-text text-[104px] font-semibold leading-[0.9] tracking-[-0.06em] [filter:drop-shadow(0_0_28px_rgb(var(--accent-glow)/0.3))] sm:text-[128px]">{openTickets}</div>
                <div className="mt-4 space-y-1 text-sm text-muted-foreground">
                  <p><span className="text-foreground">{myTickets}</span> {tt("dir zugewiesen")}</p>
                  <p><span className="text-foreground">{waitingTickets}</span> {tt("warten auf den Kunden")}</p>
                </div>
              </div>
              <Ring value={weekRate} size={150} stroke={10}>
                <div>
                  <div className="mv-num text-3xl font-semibold">{weekRate}%</div>
                  <div className="text-[10.5px] text-muted-foreground">{tt("erledigt")}<br />{tt("diese Woche")}</div>
                </div>
              </Ring>
            </div>
            <div className="mt-6 border-t border-white/[0.06] pt-4">
              <div className="mb-3 flex items-baseline justify-between">
                <span className="mv-label">{tt("Neue Tickets · 14 Tage")}</span>
                <span className="text-xs text-muted-foreground"><span className="mv-num text-foreground">{ticketsWeek}</span> {tt("in 7 Tagen")}</span>
              </div>
              <MiniBars data={ticketSeries.map((d) => ({ label: format(d.date, pat("dd.MM."), { locale: dfLocale() }), value: d.count }))} height={72} />
            </div>
          </Tile>
        ) : null}

        {/* Schnelleingabe */}
        {canCreateEvents && (
          <Tile label={tt("Schnell eintragen")} className={cn("md:col-span-6", canTickets ? "xl:col-span-7" : "xl:col-span-12")}>
            <p className="mb-4 text-[22px] font-medium tracking-[-0.03em] text-foreground/90 [font-family:var(--font-wordmark)]">
              {tt("Schreib es einfach so, wie du es sagen würdest.")}
            </p>
            <QuickAdd />
            <p className="mt-3 text-xs text-muted-foreground">{tt("Landet als persönlicher Termin im Kalender. Mit „#12“ wird er mit Ticket 12 verknüpft.")}</p>
          </Tile>
        )}

        {/* Heute */}
        <Tile label={tt("Heute")} href="/calendar?view=day" className="md:col-span-3 xl:col-span-4">
          {today.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tt("Heute steht nichts an.")}</p>
          ) : (
            <ul className="space-y-1.5">
              {today.slice(0, 4).map((o) => (
                <li key={o.occurrenceKey}>
                  <Link href={`/calendar?view=week&date=${format(o.occurrenceStart, "yyyy-MM-dd")}&event=${o.id}`} className="flex items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-white/[0.04]">
                    <span className="mv-num w-12 shrink-0 text-sm">{o.allDay ? "ganzt." : fmtTime(o.occurrenceStart)}</span>
                    <span className="min-w-0 flex-1 truncate text-sm">{o.title}</span>
                    {o.visibility === "PRIVATE" && <Lock className="size-3.5 text-muted-foreground" />}
                    {o.ticketId && <Ticket className="size-3.5 text-muted-foreground" />}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {upcoming.length > 0 && (
            <div className="mt-auto border-t border-white/[0.06] pt-3">
              {upcoming.map((o) => (
                <p key={o.occurrenceKey} className="truncate text-xs text-muted-foreground">
                  <span className="mv-num text-foreground/80">{format(o.occurrenceStart, pat("EEE dd.MM."), { locale: dfLocale() })}</span> · {o.title}
                </p>
              ))}
            </div>
          )}
        </Tile>

        {/* Meine Aufgaben */}
        <Tile label={tt("Meine Aufgaben")} href="/tasks" className="md:col-span-3 xl:col-span-3">
          {myTasks.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tt("Alles erledigt.")}</p>
          ) : (
            <ul className="space-y-3">
              {myTasks.slice(0, 4).map((t) => (
                <li key={t.id}>
                  <Link href={`/tasks?task=${t.id}`} className="block">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm">{t.title}</span>
                      <span className="mv-num shrink-0 text-xs text-muted-foreground">{t.progress}%</span>
                    </div>
                    <Meter value={t.progress} className="mt-1.5" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Tile>

        {/* Zweite Reihe */}
        {canApps && (
          <Tile label={tt("Bewerbungen")} href="/applications?status=NEW" className="md:col-span-3 xl:col-span-3">
            <div className="flex items-end justify-between">
              <div>
                <div className="mv-num text-6xl font-semibold leading-none">{newApps}</div>
                <p className="mt-2 text-xs text-muted-foreground">{tt("neu ·")} {appsTotal} {tt("insgesamt")}</p>
              </div>
              <ArrowUpRight className="size-5 text-muted-foreground" />
            </div>
            <div className="mt-4 flex h-2 gap-1 overflow-hidden rounded-full">
              {(["NEW", "IN_REVIEW", "INTERVIEW", "ACCEPTED", "REJECTED", "ON_HOLD"] as const).map((st, i) => {
                const n = appByStatus.find((a) => a.status === st)?._count ?? 0;
                if (!n) return null;
                return <div key={st} title={`${LABELS.applicationStatus[st]}: ${n}`} className="h-full rounded-full" style={{ flex: n, background: `rgb(var(--accent-glow) / ${1 - i * 0.15})` }} />;
              })}
              {appsTotal === 0 && <div className="h-full flex-1 rounded-full bg-white/[0.08]" />}
            </div>
          </Tile>
        )}

        <Tile label="Team" href="/team" className="md:col-span-3 xl:col-span-3">
          <div className="mv-num text-6xl font-semibold leading-none">{teamSize}</div>
          <p className="mt-2 text-xs text-muted-foreground">{activeMembers} {tt("aktiv ·")} {absences.length} {tt("heute abwesend")}</p>
          {absences.length > 0 && (
            <div className="mt-4 flex -space-x-2">
              {absences.slice(0, 6).map((a) => (
                <UserAvatar key={a.id} userId={a.user.id} name={displayName(a.user)} hasAvatar={!!a.user.avatarPath} className="size-8 ring-2 ring-black" />
              ))}
            </div>
          )}
        </Tile>

        <Tile label={tt("Systeme")} href="/discord" className="md:col-span-3 xl:col-span-3">
          <ul className="space-y-2.5 text-sm">
            <StatusLine label={tt("Discord-Bot")} ok={botOnline} detail={botOnline ? `${bot?.ping ?? "–"} ms` : bot?.lastHeartbeat ? fmtRelative(bot.lastHeartbeat) : "offline"} />
            <StatusLine label="Worker" ok={workerOnline} detail={workerOnline ? tt("aktiv") : tt("nicht aktiv")} />
            <StatusLine label={tt("Datenbank")} ok detail={tt("verbunden")} />
          </ul>
        </Tile>

        {canCommunity && (
          <Tile label="Community" href="/community/suggestions" className="md:col-span-3 xl:col-span-3">
            <div className="flex items-end gap-6">
              <div>
                <div className="mv-num text-5xl font-semibold leading-none">{reviewAgg?._count ? fmtAvg(reviewAgg._avg.rating) : "—"}</div>
                <p className="mt-2 text-xs text-muted-foreground">{tt("★ aus")} {reviewAgg?._count ?? 0} {tt("Bewertungen")}</p>
              </div>
              <div>
                <div className="mv-num text-5xl font-semibold leading-none">{openSuggestions}</div>
                <p className="mt-2 text-xs text-muted-foreground">{tt("offene Vorschläge")}</p>
              </div>
            </div>
          </Tile>
        )}

        {/* Dritte Reihe */}
        {canTickets && (
          <Tile label={tt("Dringende Tickets")} href="/tickets?view=open" className="md:col-span-6 xl:col-span-7">
            {urgentTickets.length === 0 ? (
              <p className="text-sm text-muted-foreground">{tt("Keine offenen Tickets.")}</p>
            ) : (
              <ul className="-mx-2">
                {urgentTickets.map((t) => (
                  <li key={t.id}>
                    <Link href={`/tickets/${t.number}`} className="flex items-center gap-4 rounded-xl px-2 py-2.5 transition-colors hover:bg-white/[0.04]">
                      <span className="mv-num w-14 shrink-0 text-xs text-muted-foreground">{ticketNo(t.number)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{t.subject}</span>
                        <span className="block truncate text-xs text-muted-foreground">{t.category.label} · {t.assignee ? ticketName(t.assignee) : tt("nicht zugewiesen")}</span>
                      </span>
                      <span className={cn("mv-chip shrink-0 px-2.5 py-0.5 text-[11px]", t.priority === "URGENT" || t.priority === "HIGH" ? "mv-accent" : "text-foreground/70")}>
                        {LABELS.priority[t.priority]}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Tile>
        )}

        <Tile label={tt("Aktivität")} className={cn("md:col-span-6", canTickets ? "xl:col-span-5" : "xl:col-span-12")}>
          {activity.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tt("Noch keine Aktivität.")}</p>
          ) : (
            <ol className="space-y-3">
              {activity.map((e) => (
                <li key={e.id} className="flex gap-3">
                  <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", e.severity === "ERROR" || e.severity === "WARNING" ? "bg-brand shadow-[0_0_8px_rgb(var(--accent-glow)/0.7)]" : "bg-white/35")} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm">{trs(e.summary)}</span>
                    <span className="block text-[11px] text-muted-foreground">{e.actorLabel} · {fmtRelative(e.createdAt)}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Tile>
      </div>
    </>
  );
}

function StatusLine({ label, ok, detail }: { label: string; ok: boolean; detail: string }) {
  return (
    <li className="flex items-center gap-3">
      <span className={cn("size-2 shrink-0 rounded-full", ok ? "bg-brand shadow-[0_0_10px_2px_rgb(var(--accent-glow)/0.5)]" : "bg-white/20")} />
      <span className="flex-1">{label}</span>
      <span className="text-xs text-muted-foreground">{detail}</span>
    </li>
  );
}
