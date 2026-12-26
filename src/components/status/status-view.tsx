import { cn } from "@/lib/utils";
import { t as tt, intlLocale } from "@/lib/i18n";
import {
  IMPACT_LABEL, PHASE_LABEL, STATE_LABEL, barLevel, formatUptime, serviceLabel, uptimeOver, uptimePercent,
  type BarLevel, type Impact, type Phase, type ServiceState,
} from "@/lib/status/services";
import type { StatusPageData } from "@/lib/server/status-data";

/* Darstellung der Statusseite – reine Server-Komponenten, keine Interaktion nötig. */

const STATE_DOT: Record<ServiceState, string> = {
  ok: "bg-emerald-400 shadow-[0_0_10px_rgb(52_211_153/0.6)]",
  degraded: "bg-amber-400 shadow-[0_0_10px_rgb(251_191_36/0.6)]",
  down: "bg-red-500 shadow-[0_0_10px_rgb(239_68_68/0.6)]",
  unknown: "bg-white/25",
};
const STATE_TEXT: Record<ServiceState, string> = { ok: "text-emerald-400", degraded: "text-amber-400", down: "text-red-400", unknown: "text-muted-foreground" };
const BAR: Record<BarLevel, string> = { ok: "bg-emerald-400/85", minor: "bg-amber-400/90", major: "bg-orange-500/90", down: "bg-red-500/90", none: "bg-white/[0.08]" };
const IMPACT_STYLE: Record<Impact, string> = {
  MINOR: "border-amber-400/30 bg-amber-400/10 text-amber-300",
  MAJOR: "border-orange-500/30 bg-orange-500/10 text-orange-300",
  CRITICAL: "border-red-500/30 bg-red-500/10 text-red-300",
  MAINTENANCE: "border-[#5b9cff]/30 bg-[#5b9cff]/10 text-[#8db8ff]",
};
const OVERALL_STYLE = {
  ok: { ring: "border-emerald-400/25", glow: "from-emerald-400/15", dot: STATE_DOT.ok },
  degraded: { ring: "border-amber-400/25", glow: "from-amber-400/15", dot: STATE_DOT.degraded },
  major: { ring: "border-red-500/30", glow: "from-red-500/15", dot: STATE_DOT.down },
  maintenance: { ring: "border-[#5b9cff]/30", glow: "from-[#5b9cff]/15", dot: "bg-[#5b9cff]" },
} as const;

const tz = "Europe/Berlin";
const fmtTime = (d: Date | string) => new Intl.DateTimeFormat(intlLocale(), { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(new Date(d));
const fmtDateTime = (d: Date | string) =>
  new Intl.DateTimeFormat(intlLocale(), { timeZone: tz, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(d));
const fmtDay = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Intl.DateTimeFormat(intlLocale(), { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(Date.UTC(y, m - 1, d)));
};
const shortDay = (day: string) => day.split("-").reverse().join(".");

function duration(from: Date, to: Date) {
  const min = Math.max(1, Math.round((to.getTime() - from.getTime()) / 60_000));
  if (min < 60) return tt("{0} Min.", min);
  const h = Math.floor(min / 60);
  return min % 60 ? tt("{0} Std. {1} Min.", h, min % 60) : tt("{0} Std.", h);
}

export function OverallBanner({ data }: { data: StatusPageData }) {
  const s = OVERALL_STYLE[data.overall.level];
  return (
    <section className={cn("relative overflow-hidden rounded-3xl border bg-white/[0.02] p-6 sm:p-8", s.ring)}>
      <div aria-hidden className={cn("pointer-events-none absolute inset-0 bg-gradient-to-br to-transparent", s.glow)} />
      <div className="relative flex flex-wrap items-center gap-4">
        <span className={cn("size-3.5 rounded-full", s.dot)} />
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{data.overall.label}</h1>
        <p className="ml-auto text-sm text-muted-foreground">
          {data.stale ? tt("Überwachung liefert gerade keine Daten") : data.lastCheck ? tt("Zuletzt geprüft um {0} Uhr", fmtTime(data.lastCheck)) : tt("Noch keine Messungen")}
        </p>
      </div>
    </section>
  );
}

type IncidentRow = StatusPageData["open"][number];

export function IncidentCard({ incident, compact = false }: { incident: IncidentRow; compact?: boolean }) {
  const services = (incident.services as string[]) ?? [];
  return (
    <article className="nx-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn("rounded-full border px-2.5 py-0.5 text-xs font-medium", IMPACT_STYLE[incident.impact as Impact])}>{IMPACT_LABEL[incident.impact as Impact]}</span>
        {services.map((k) => (
          <span key={k} className="rounded-full border border-white/10 px-2.5 py-0.5 text-xs text-muted-foreground">{serviceLabel(k)}</span>
        ))}
        <span className="ml-auto text-xs text-muted-foreground">
          {incident.resolvedAt ? tt("Dauer {0}", duration(incident.startedAt, incident.resolvedAt)) : `seit ${fmtDateTime(incident.startedAt)}`}
        </span>
      </div>
      <h3 className="mt-3 text-base font-semibold">{incident.title}</h3>
      <ol className={cn("mt-4 space-y-4 border-l border-white/10 pl-4", compact && "space-y-3")}>
        {(compact ? incident.updates.slice(0, 2) : incident.updates).map((u) => (
          <li key={u.id} className="relative">
            <span aria-hidden className={cn("absolute -left-[21px] top-1.5 size-2 rounded-full", u.phase === "RESOLVED" ? "bg-emerald-400" : "bg-white/40")} />
            <p className="text-sm">
              <span className="font-medium">{PHASE_LABEL[u.phase as Phase]}</span>
              <span className="text-muted-foreground"> · {fmtDateTime(u.createdAt)}</span>
            </p>
            <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{u.message}</p>
          </li>
        ))}
      </ol>
    </article>
  );
}

export function ServiceList({ data }: { data: StatusPageData }) {
  return (
    <section className="nx-card divide-y divide-white/[0.06] overflow-hidden">
      {data.services.map((s) => {
        const total = uptimeOver(s.history.map((h) => h.counts));
        return (
          <div key={s.key} className="p-5 sm:p-6">
            <div className="flex items-start gap-4">
              <div className="min-w-0">
                <h3 className="font-medium">{s.label}</h3>
                <p className="mt-0.5 text-sm text-muted-foreground">{s.description}</p>
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-2 text-sm">
                <span className={cn("size-2.5 rounded-full", STATE_DOT[s.state])} />
                <span className={STATE_TEXT[s.state]}>{STATE_LABEL[s.state]}</span>
              </div>
            </div>
            {s.message && s.state !== "ok" && <p className="mt-2 text-xs text-muted-foreground">{s.message}</p>}
            <div className="mt-4 flex h-9 items-stretch gap-[2px]" role="img" aria-label={tt("Verfügbarkeit {0}: {1} in den letzten {2} Tagen", s.label, formatUptime(total), s.history.length)}>
              {s.history.map((h, i) => {
                const pct = uptimePercent(h.counts);
                return (
                  <span
                    key={h.day}
                    title={`${shortDay(h.day)} · ${pct === null ? tt("keine Daten") : formatUptime(pct)}`}
                    className={cn("flex-1 rounded-[3px] transition-opacity hover:opacity-70", BAR[barLevel(pct)], i < s.history.length - 30 && "hidden sm:block")}
                  />
                );
              })}
            </div>
            <div className="mt-2 flex items-center text-xs text-muted-foreground">
              <span className="sm:hidden">{tt("vor 30 Tagen")}</span>
              <span className="hidden sm:inline">{tt("vor")} {s.history.length} {tt("Tagen")}</span>
              <span className="mx-3 h-px flex-1 bg-white/[0.06]" />
              <span>{formatUptime(total)} {tt("verfügbar")}</span>
              <span className="mx-3 h-px flex-1 bg-white/[0.06]" />
              <span>{tt("heute")}</span>
            </div>
          </div>
        );
      })}
    </section>
  );
}

export function IncidentHistory({ data, days = 14 }: { data: StatusPageData; days?: number }) {
  const shown = data.days.slice(-days).reverse();
  const byDay = new Map<string, IncidentRow[]>();
  for (const i of data.recent) {
    const d = new Intl.DateTimeFormat("sv-SE", { timeZone: tz }).format(i.startedAt);
    byDay.set(d, [...(byDay.get(d) ?? []), i]);
  }
  return (
    <section className="space-y-6">
      {shown.map((day) => (
        <div key={day}>
          <h3 className="border-b border-white/[0.06] pb-2 text-sm font-medium">{fmtDay(day)}</h3>
          {byDay.get(day)?.length ? (
            <div className="mt-3 space-y-3">{byDay.get(day)!.map((i) => <IncidentCard key={i.id} incident={i} compact />)}</div>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">{tt("Keine Störungen gemeldet.")}</p>
          )}
        </div>
      ))}
    </section>
  );
}

export function BarLegend() {
  const items: [BarLevel, string][] = [["ok", "≥ 99,9 %"], ["minor", "≥ 99 %"], ["major", "≥ 95 %"], ["down", "< 95 %"], ["none", tt("keine Daten")]];
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
      {items.map(([l, t]) => (
        <span key={l} className="inline-flex items-center gap-1.5"><span className={cn("size-2.5 rounded-[3px]", BAR[l])} />{t}</span>
      ))}
    </div>
  );
}
