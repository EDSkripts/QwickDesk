import { daysAgo } from "@/lib/time";
import type { Metadata } from "next";
import Link from "next/link";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { dailyCounts } from "@/lib/server/queries";
import { REPORT_CATEGORIES } from "@/lib/server/settings";
import { PageHeader, Panel, StatCard } from "@/components/common/page";
import { BarsChart, DonutChart, TrendChart } from "@/components/common/charts";
import { LABELS, displayName } from "@/lib/format";
import { sp, type PageArgs } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Statistiken" };

const TABS = [
  { key: "tickets", label: "Tickets" },
  { key: "applications", label: "Bewerbungen" },
  { key: "team", label: "Team & Aufgaben" },
  { key: "reviews", label: "Bewertungen" },
  { key: "activity", label: "Aktivität" },
] as const;
const RANGES = [7, 30, 90] as const;
const COLORS = ["#e5e5e5", "#2fc77a", "#f5a524", "#a78bfa", "#f0525f", "#38bdf8", "#94a3b8"];

const day = (d: Date) => format(d, "dd.MM.", { locale: de });
function merge(...series: { key: string; rows: { date: Date; count: number }[] }[]) {
  return series[0]!.rows.map((r, i) => ({ label: day(r.date), ...Object.fromEntries(series.map((s) => [s.key, s.rows[i]?.count ?? 0])) }));
}
function hours(ms: number | null) {
  if (ms === null || Number.isNaN(ms)) return "—";
  const h = ms / 3_600_000;
  return h < 1 ? `${Math.round(h * 60)} Min.` : h < 48 ? `${h.toFixed(1).replace(".", ",")} Std.` : `${(h / 24).toFixed(1).replace(".", ",")} Tage`;
}

export default async function AnalyticsPage({ searchParams }: PageArgs) {
  await requirePermission("analytics.view");
  const params = await searchParams;
  const tab = TABS.some((t) => t.key === sp(params, "tab")) ? sp(params, "tab")! : "tickets";
  const days = RANGES.includes(Number(sp(params, "days")) as never) ? Number(sp(params, "days")) : 30;
  const since = daysAgo(days);

  return (
    <>
      <PageHeader kicker="Auswertung" title="Statistiken" description={`Echte Kennzahlen aus der Datenbank – letzte ${days} Tage.`} />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <Link key={t.key} href={`/analytics?tab=${t.key}&days=${days}`} className={cn("rounded-lg border px-3 py-1.5 text-sm", tab === t.key ? "border-white/20 bg-white/[0.07]" : "text-muted-foreground hover:text-foreground")}>{t.label}</Link>
          ))}
        </div>
        <div className="flex gap-1">
          {RANGES.map((r) => (
            <Link key={r} href={`/analytics?tab=${tab}&days=${r}`} className={cn("rounded-md px-2.5 py-1 text-xs", days === r ? "bg-white/[0.08] text-foreground" : "text-muted-foreground hover:text-foreground")}>{r} Tage</Link>
          ))}
        </div>
      </div>
      {tab === "tickets" && <TicketStats days={days} since={since} />}
      {tab === "applications" && <ApplicationStats days={days} since={since} />}
      {tab === "team" && <TeamStats days={days} since={since} />}
      {tab === "activity" && <ActivityStats days={days} since={since} />}
      {tab === "reviews" && <ReviewStats days={days} since={since} />}
    </>
  );
}

async function TicketStats({ days, since }: { days: number; since: Date }) {
  const [created, closed, byStatus, byCategory, categories, resolution, firstResponse, staff] = await Promise.all([
    dailyCounts("Ticket", "createdAt", days),
    dailyCounts("Ticket", "closedAt", days),
    db.ticket.groupBy({ by: ["status"], _count: true }),
    db.ticket.groupBy({ by: ["categoryId"], where: { createdAt: { gte: since } }, _count: true }),
    db.ticketCategory.findMany(),
    db.$queryRaw<{ avg: number | null }[]>`SELECT CAST(AVG(TIMESTAMPDIFF(MICROSECOND, createdAt, closedAt)) / 1000 AS DOUBLE) AS avg FROM Ticket WHERE closedAt IS NOT NULL AND createdAt >= ${since}`,
    db.$queryRaw<{ avg: number | null }[]>`
      SELECT CAST(AVG(TIMESTAMPDIFF(MICROSECOND, t.createdAt, m.first)) / 1000 AS DOUBLE) AS avg
      FROM Ticket t JOIN (SELECT ticketId, MIN(createdAt) AS first FROM TicketMessage WHERE isStaff = 1 AND source <> 'SYSTEM' GROUP BY ticketId) m ON m.ticketId = t.id
      WHERE t.createdAt >= ${since}`,
    db.ticketMessage.groupBy({ by: ["authorUserId"], where: { isStaff: true, source: { not: "SYSTEM" }, authorUserId: { not: null }, createdAt: { gte: since } }, _count: true, orderBy: { _count: { authorUserId: "desc" } }, take: 8 }),
  ]);
  const staffUsers = await db.user.findMany({ where: { id: { in: staff.map((s) => s.authorUserId!) } } });
  const total = created.reduce((a, r) => a + r.count, 0);
  const done = closed.reduce((a, r) => a + r.count, 0);
  const open = byStatus.filter((s) => ["OPEN", "IN_PROGRESS", "WAITING"].includes(s.status)).reduce((a, s) => a + s._count, 0);
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Neue Tickets" value={total} />
        <StatCard label="Geschlossen" value={done} tone="success" />
        <StatCard label="Ø erste Antwort" value={hours(firstResponse[0]?.avg ?? null)} />
        <StatCard label="Ø Bearbeitungszeit" value={hours(resolution[0]?.avg ?? null)} hint={`${open} aktuell offen`} />
      </div>
      <Panel title="Eingang & Abschluss pro Tag"><TrendChart data={merge({ key: "neu", rows: created }, { key: "geschlossen", rows: closed })} series={[{ key: "neu", label: "Neu", color: COLORS[0] }, { key: "geschlossen", label: "Geschlossen", color: COLORS[1] }]} /></Panel>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Nach Kategorie">
          <BarsChart data={byCategory.map((c) => ({ label: categories.find((x) => x.id === c.categoryId)?.label ?? "?", anzahl: c._count }))} series={[{ key: "anzahl", label: "Tickets", color: COLORS[0] }]} />
        </Panel>
        <Panel title="Aktueller Status (alle Tickets)">
          <DonutChart data={byStatus.map((s, i) => ({ name: LABELS.ticketStatus[s.status], value: s._count, color: COLORS[i % COLORS.length] }))} />
        </Panel>
      </div>
      <Panel title="Antworten pro Teammitglied">
        {staff.length === 0 ? <p className="text-sm text-muted-foreground">Keine Team-Antworten im Zeitraum.</p> : (
          <BarsChart data={staff.map((s) => ({ label: displayName(staffUsers.find((u) => u.id === s.authorUserId)), antworten: s._count }))} series={[{ key: "antworten", label: "Antworten", color: COLORS[3] }]} />
        )}
      </Panel>
    </div>
  );
}

async function ApplicationStats({ days, since }: { days: number; since: Date }) {
  const [perDay, byStatus, byPosition, positions, decided, decisionTime] = await Promise.all([
    dailyCounts("Application", "submittedAt", days),
    db.application.groupBy({ by: ["status"], where: { submittedAt: { gte: since } }, _count: true }),
    db.application.groupBy({ by: ["positionId"], where: { submittedAt: { gte: since } }, _count: true }),
    db.applicationPosition.findMany(),
    db.application.groupBy({ by: ["status"], where: { decidedAt: { gte: since }, status: { in: ["ACCEPTED", "REJECTED"] } }, _count: true }),
    db.$queryRaw<{ avg: number | null }[]>`SELECT CAST(AVG(TIMESTAMPDIFF(MICROSECOND, submittedAt, decidedAt)) / 1000 AS DOUBLE) AS avg FROM Application WHERE decidedAt >= ${since}`,
  ]);
  const total = perDay.reduce((a, r) => a + r.count, 0);
  const acc = decided.find((d) => d.status === "ACCEPTED")?._count ?? 0;
  const rej = decided.find((d) => d.status === "REJECTED")?._count ?? 0;
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Eingegangen" value={total} />
        <StatCard label="Angenommen" value={acc} tone="success" />
        <StatCard label="Annahmequote" value={acc + rej ? `${Math.round((acc / (acc + rej)) * 100)} %` : "—"} hint={`${acc + rej} Entscheidungen`} />
        <StatCard label="Ø bis zur Entscheidung" value={hours(decisionTime[0]?.avg ?? null)} />
      </div>
      <Panel title="Bewerbungen pro Tag"><TrendChart data={merge({ key: "bewerbungen", rows: perDay })} series={[{ key: "bewerbungen", label: "Bewerbungen", color: COLORS[3] }]} /></Panel>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Nach Position"><BarsChart data={byPosition.map((p) => ({ label: positions.find((x) => x.id === p.positionId)?.name ?? "?", anzahl: p._count }))} series={[{ key: "anzahl", label: "Bewerbungen", color: COLORS[0] }]} /></Panel>
        <Panel title="Status im Zeitraum"><DonutChart data={byStatus.map((s, i) => ({ name: LABELS.applicationStatus[s.status], value: s._count, color: COLORS[i % COLORS.length] }))} /></Panel>
      </div>
    </div>
  );
}

async function TeamStats({ days, since }: { days: number; since: Date }) {
  const [byRole, roles, byDept, departments, completed, tasksByStatus, absences, topCompleters] = await Promise.all([
    db.user.groupBy({ by: ["roleId"], where: { status: "ACTIVE" }, _count: true }),
    db.role.findMany(),
    db.teamMember.groupBy({ by: ["departmentId"], where: { status: { not: "LEFT" } }, _count: true }),
    db.department.findMany(),
    dailyCounts("Task", "completedAt", days),
    db.task.groupBy({ by: ["status"], _count: true }),
    db.absence.groupBy({ by: ["type"], where: { status: "APPROVED", startDate: { gte: since } }, _count: true }),
    db.task.groupBy({ by: ["assigneeId"], where: { status: "DONE", completedAt: { gte: since }, assigneeId: { not: null } }, _count: true, orderBy: { _count: { assigneeId: "desc" } }, take: 8 }),
  ]);
  const users = await db.user.findMany({ where: { id: { in: topCompleters.map((t) => t.assigneeId!) } } });
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Aktive Benutzer" value={byRole.reduce((a, r) => a + r._count, 0)} />
        <StatCard label="Erledigte Aufgaben" value={completed.reduce((a, r) => a + r.count, 0)} tone="success" />
        <StatCard label="Offene Aufgaben" value={tasksByStatus.filter((t) => ["OPEN", "IN_PROGRESS", "WAITING"].includes(t.status)).reduce((a, t) => a + t._count, 0)} />
        <StatCard label="Genehmigte Abwesenheiten" value={absences.reduce((a, r) => a + r._count, 0)} />
      </div>
      <Panel title="Erledigte Aufgaben pro Tag"><TrendChart data={merge({ key: "erledigt", rows: completed })} series={[{ key: "erledigt", label: "Erledigt", color: COLORS[1] }]} /></Panel>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Mitglieder nach Rolle"><DonutChart data={byRole.map((r) => { const role = roles.find((x) => x.id === r.roleId); return { name: role?.name ?? "?", value: r._count, color: role?.color }; })} /></Panel>
        <Panel title="Mitglieder nach Abteilung"><BarsChart data={byDept.map((d) => ({ label: departments.find((x) => x.id === d.departmentId)?.name ?? "Ohne Abteilung", anzahl: d._count }))} series={[{ key: "anzahl", label: "Mitglieder", color: COLORS[0] }]} /></Panel>
      </div>
      <Panel title="Meiste erledigte Aufgaben">
        {topCompleters.length === 0 ? <p className="text-sm text-muted-foreground">Keine erledigten Aufgaben im Zeitraum.</p> : (
          <BarsChart data={topCompleters.map((t) => ({ label: displayName(users.find((u) => u.id === t.assigneeId)), erledigt: t._count }))} series={[{ key: "erledigt", label: "Erledigt", color: COLORS[1] }]} />
        )}
      </Panel>
    </div>
  );
}

async function ActivityStats({ days, since }: { days: number; since: Date }) {
  const [perDay, byCategory, bySource, bySeverity] = await Promise.all([
    dailyCounts("SystemEvent", "createdAt", days),
    db.systemEvent.groupBy({ by: ["category"], where: { createdAt: { gte: since } }, _count: true }),
    db.systemEvent.groupBy({ by: ["source"], where: { createdAt: { gte: since } }, _count: true }),
    db.systemEvent.groupBy({ by: ["severity"], where: { createdAt: { gte: since } }, _count: true }),
  ]);
  const sev = (s: string) => bySeverity.find((x) => x.severity === s)?._count ?? 0;
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Ereignisse" value={perDay.reduce((a, r) => a + r.count, 0)} />
        <StatCard label="Erfolge" value={sev("SUCCESS")} tone="success" />
        <StatCard label="Warnungen" value={sev("WARNING")} tone="warning" />
        <StatCard label="Fehler & Sicherheit" value={sev("ERROR") + sev("SECURITY")} tone="danger" />
      </div>
      <Panel title="Ereignisse pro Tag"><TrendChart data={merge({ key: "ereignisse", rows: perDay })} series={[{ key: "ereignisse", label: "Ereignisse", color: COLORS[0] }]} /></Panel>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Nach Bereich"><BarsChart data={byCategory.map((c) => ({ label: REPORT_CATEGORIES[c.category as keyof typeof REPORT_CATEGORIES] ?? c.category, anzahl: c._count }))} series={[{ key: "anzahl", label: "Ereignisse", color: COLORS[0] }]} /></Panel>
        <Panel title="Nach Quelle"><DonutChart data={bySource.map((s, i) => ({ name: LABELS.source[s.source], value: s._count, color: COLORS[i % COLORS.length] }))} /></Panel>
      </div>
    </div>
  );
}

const STAR_COLORS: Record<number, string> = { 1: "#f0525f", 2: "#f5a524", 3: "#94a3b8", 4: "#38bdf8", 5: "#2fc77a" };
const stars = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);
const avgText = (v: number | null | undefined) => (v == null ? "—" : `${v.toFixed(2).replace(".", ",")} ★`);

/** Discord-Bewertungen (Bot-Modul „Bewertungen“). Ausgeblendete Bewertungen zählen – wie im Bot – nicht in den Durchschnitt. */
async function ReviewStats({ days, since }: { days: number; since: Date }) {
  const visible = { hidden: false };
  const [perDay, all, inRange, byRating, hiddenCount, replied, latest] = await Promise.all([
    dailyCounts("Review", "createdAt", days),
    db.review.aggregate({ where: visible, _avg: { rating: true }, _count: true }),
    db.review.aggregate({ where: { ...visible, createdAt: { gte: since } }, _avg: { rating: true }, _count: true }),
    db.review.groupBy({ by: ["rating"], where: visible, _count: true }),
    db.review.count({ where: { hidden: true } }),
    db.review.count({ where: { ...visible, staffReply: { not: null } } }),
    db.review.findMany({ where: visible, orderBy: { createdAt: "desc" }, take: 8, select: { id: true, number: true, userTag: true, rating: true, comment: true, staffReply: true, createdAt: true } }),
  ]);
  const count = (r: number) => byRating.find((x) => x.rating === r)?._count ?? 0;
  const positive = all._count ? Math.round(((count(4) + count(5)) / all._count) * 100) : null;
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Durchschnitt" value={avgText(all._avg.rating)} hint={`aus ${all._count} Bewertungen`} tone="brand" />
        <StatCard label={`Neu (${days} Tage)`} value={inRange._count} hint={inRange._count ? `Ø ${avgText(inRange._avg.rating)}` : "keine im Zeitraum"} />
        <StatCard label="Positiv (4–5 ★)" value={positive == null ? "—" : `${positive} %`} tone="success" />
        <StatCard label="Mit Team-Antwort" value={all._count ? `${Math.round((replied / all._count) * 100)} %` : "—"} hint={hiddenCount ? `${hiddenCount} ausgeblendet` : undefined} />
      </div>
      <Panel title="Neue Bewertungen pro Tag"><TrendChart data={merge({ key: "bewertungen", rows: perDay })} series={[{ key: "bewertungen", label: "Bewertungen", color: COLORS[2] }]} /></Panel>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Verteilung der Sterne">
          {all._count === 0 ? <p className="text-sm text-muted-foreground">Noch keine Bewertungen.</p> : (
            <BarsChart data={[5, 4, 3, 2, 1].map((r) => ({ label: `${r} ★`, anzahl: count(r) }))} series={[{ key: "anzahl", label: "Bewertungen", color: COLORS[2] }]} />
          )}
        </Panel>
        <Panel title="Anteile">
          {all._count === 0 ? <p className="text-sm text-muted-foreground">Noch keine Bewertungen.</p> : (
            <DonutChart data={[5, 4, 3, 2, 1].filter((r) => count(r) > 0).map((r) => ({ name: `${r} Sterne`, value: count(r), color: STAR_COLORS[r] }))} />
          )}
        </Panel>
      </div>
      <Panel title="Neueste Bewertungen" actions={<Link href="/bot/reviews" className="text-xs text-muted-foreground hover:text-foreground">Alle verwalten →</Link>}>
        {latest.length === 0 ? <p className="text-sm text-muted-foreground">Noch keine Bewertungen.</p> : (
          <ul className="divide-y divide-white/[0.06]">
            {latest.map((r) => (
              <li key={r.id} className="flex gap-4 py-3 first:pt-0 last:pb-0">
                <span className="nx-num w-10 shrink-0 text-xs text-muted-foreground">#{r.number}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-3">
                    <span className="text-sm font-medium">{r.userTag}</span>
                    <span className="text-sm tracking-wider" style={{ color: STAR_COLORS[r.rating] }} aria-label={`${r.rating} von 5 Sternen`}>{stars(r.rating)}</span>
                    <span className="text-xs text-muted-foreground">{format(r.createdAt, "dd.MM.yyyy", { locale: de })}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{r.comment}</p>
                  {r.staffReply && <p className="mt-1 line-clamp-1 text-xs text-muted-foreground/80">↳ Team: {r.staffReply}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
