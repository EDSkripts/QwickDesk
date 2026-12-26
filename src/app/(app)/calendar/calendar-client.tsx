"use client";

import { useEffect, useMemo, useState } from "react";
import { t as tt } from "@/lib/i18n";
import { RsvpPill } from "../tickets/ticket-client";
import { useRouter } from "next/navigation";
import {
  addDays, addMonths, addWeeks, differenceInCalendarDays, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, isToday, startOfDay,
  startOfMonth, startOfWeek,
} from "date-fns";
import { dfLocale, pat, fmtDate } from "@/lib/format";
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Lock, MapPin, Pencil, Plus, Repeat, Sparkles, Ticket, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialogTrigger, FormDialog, FormRow, NativeSelect } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { EmptyState, Pill, StatusPill } from "@/components/common/page";
import { LABELS } from "@/lib/format";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { deleteEvent, moveEvent, quickAddEvent, respondEvent, saveEvent } from "./actions";

export type ViewMode = "month" | "week" | "day" | "list";
export type CalFilter = "all" | "mine" | "team";
export type CalEvent = {
  key: string; id: string; title: string; description: string | null; location: string | null; start: string; end: string;
  seriesStart: string; seriesEnd: string; allDay: boolean; category: keyof typeof LABELS.eventCategory; visibility: "PRIVATE" | "TEAM";
  status: keyof typeof LABELS.eventStatus; recurrence: keyof typeof LABELS.recurrence; recurrenceInterval: number; recurrenceUntil: string | null;
  reminderMinutes: number | null; notifyDiscord: boolean; creator: { id: string; name: string } | null;
  participants: { userId: string; name: string; status: keyof typeof LABELS.participantStatus }[]; myStatus: string | null; canEdit: boolean;
  ticket: { id: string; number: number; subject: string; rsvp?: string | null } | null;
  kind: "event" | "absence";
};

/* Schwarz-weiß: Kategorien über Helligkeit, persönliche Termine gestrichelt umrandet */
const CAT_STYLE: Record<string, string> = {
  MEETING: "mv-accent mv-accent-glow",
  TEAM_EVENT: "bg-white/[0.17] text-white ring-1 ring-inset ring-white/20",
  INTERVIEW: "bg-white/[0.09] text-white ring-1 ring-inset ring-white/30",
  INTERNAL: "bg-white/[0.06] text-white/90 ring-1 ring-inset ring-white/12",
  OTHER: "bg-white/[0.04] text-white/80 ring-1 ring-inset ring-white/10",
  ABSENCE: "bg-[repeating-linear-gradient(135deg,rgb(255_255_255/0.05)_0_6px,transparent_6px_12px)] text-muted-foreground ring-1 ring-inset ring-white/10",
};
const styleOf = (e: CalEvent) =>
  (e.kind === "absence" ? CAT_STYLE.ABSENCE : CAT_STYLE[e.category]) +
  (e.kind === "event" && e.visibility === "PRIVATE" ? " outline outline-1 outline-dashed outline-white/50 -outline-offset-[3px]" : "") +
  (e.status === "CANCELLED" ? " line-through opacity-50" : "");

const HOUR_PX = 56;
const SNAP_MIN = 15;
const toLocalInput = (d: Date) => format(d, "yyyy-MM-dd'T'HH:mm");

export function CalendarView({ view, anchor, events, users, canCreate, selfId, openEventId, cal, tickets, newForTicket }: {
  view: ViewMode; anchor: string; events: CalEvent[]; users: { id: string; name: string }[]; canCreate: boolean; selfId: string; openEventId: string | null;
  cal: CalFilter; tickets: { id: string; label: string }[]; newForTicket: string | null;
}) {
  const router = useRouter();
  const date = new Date(anchor);
  const [detail, setDetail] = useState<CalEvent | null>(null);
  const [editing, setEditing] = useState<{ event?: CalEvent; start?: Date; ticketId?: string } | null>(
    newForTicket && canCreate ? { ticketId: newForTicket, start: nextHalfHour() } : null,
  );
  const { run } = useAction();

  // Über ?event=… verlinkter Termin: beim ersten Auftauchen öffnen (State-Anpassung während des Renderns)
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  if (openEventId && openedFor !== openEventId) {
    const ev = events.find((e) => e.id === openEventId);
    if (ev) {
      setOpenedFor(openEventId);
      setDetail(ev);
    }
  }

  const url = (v: ViewMode, d: Date, c: CalFilter = cal) => `/calendar?view=${v}&date=${format(d, "yyyy-MM-dd")}${c === "all" ? "" : `&cal=${c}`}`;
  const go = (v: ViewMode, d: Date) => router.push(url(v, d));
  const shift = (dir: 1 | -1) => {
    const d = view === "month" ? addMonths(date, dir) : view === "week" ? addWeeks(date, dir) : view === "day" ? addDays(date, dir) : addDays(date, dir * 30);
    go(view, d);
  };
  const title =
    view === "month" ? format(date, pat("MMMM yyyy"), { locale: dfLocale() })
      : view === "week" ? `${format(startOfWeek(date, { weekStartsOn: 1 }), pat("d. MMM"), { locale: dfLocale() })} – ${format(endOfWeek(date, { weekStartsOn: 1 }), pat("d. MMM yyyy"), { locale: dfLocale() })}`
        : view === "day" ? format(date, pat("EEEE, d. MMMM yyyy"), { locale: dfLocale() })
          : tt("Ab {0}", format(date, pat("d. MMMM yyyy"), { locale: dfLocale() }));

  const onDrop = (key: string, target: Date, keepTime: boolean) => {
    const ev = events.find((e) => e.key === key);
    if (!ev || !ev.canEdit) return;
    const start = new Date(ev.start);
    const delta = keepTime ? differenceInCalendarDays(target, start) * 86_400_000 : target.getTime() - start.getTime();
    if (delta !== 0) run(() => moveEvent({ id: ev.id, deltaMs: delta }));
  };
  const onResize = (key: string, endDeltaMs: number) => {
    const ev = events.find((e) => e.key === key);
    if (!ev || !ev.canEdit || endDeltaMs === 0) return;
    run(() => moveEvent({ id: ev.id, deltaMs: 0, endDeltaMs }));
  };

  const weekStart = startOfWeek(date, { weekStartsOn: 1 });
  const weekEvents = events.filter((e) => e.kind === "event" && new Date(e.start) < addDays(weekStart, 7) && new Date(e.end) > weekStart);
  const mineCount = weekEvents.filter((e) => e.visibility === "PRIVATE").length;
  const ticketCount = weekEvents.filter((e) => e.ticket).length;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
        <div className="min-w-0">
          <p className="mv-label mb-2">{view === "week" ? tt("Kalenderwoche {0}", format(date, "I")) : tt("Kalender")}</p>
          <div className="flex items-center gap-2">
            <h1 className="truncate text-2xl font-semibold capitalize tracking-[-0.03em] sm:text-[30px]">{title}</h1>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
          <div className="mv-chip inline-flex p-1" role="tablist" aria-label={tt("Kalender wählen")}>
            {(["all", "mine", "team"] as const).map((c) => (
              <button
                key={c}
                role="tab"
                aria-selected={cal === c}
                onClick={() => router.push(url(view, date, c))}
                className={cn("rounded-full px-3.5 py-1.5 text-[13px] text-foreground/60 transition-colors hover:text-foreground", cal === c && "mv-accent hover:text-[color:var(--accent-fg)]")}
              >
                {{ all: tt("Alle"), mine: tt("Persönlich"), team: tt("Geteilt") }[c]}
              </button>
            ))}
          </div>
          <div className="mv-chip inline-flex p-1">
            {(["day", "week", "month", "list"] as const).map((v) => (
              <button
                key={v}
                onClick={() => go(v, date)}
                className={cn("rounded-full px-3.5 py-1.5 text-[13px] text-foreground/60 transition-colors hover:text-foreground", view === v && "bg-white/[0.12] text-foreground")}
              >
                {{ day: tt("Tag"), week: tt("Woche"), month: tt("Monat"), list: tt("Liste") }[v]}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <Button variant="outline" size="icon" className="mv-chip size-9 border-0" onClick={() => shift(-1)} aria-label={tt("Zurück")}><ChevronLeft /></Button>
            <Button variant="outline" className="mv-chip h-9 border-0 px-4" onClick={() => go(view, new Date())}>{tt("Heute")}</Button>
            <Button variant="outline" size="icon" className="mv-chip size-9 border-0" onClick={() => shift(1)} aria-label={tt("Weiter")}><ChevronRight /></Button>
          </div>
        </div>
      </div>

      {canCreate && (
        <div className="flex flex-col gap-3 lg:flex-row">
          <QuickAdd shared={cal === "team"} onAdded={(d) => router.push(url(view === "list" ? "week" : view, new Date(`${d}T12:00:00`)))} className="flex-1" />
          <Button className="h-12 px-5" onClick={() => setEditing({ start: nextHalfHour() })}><Plus /> {tt("Termin")}</Button>
        </div>
      )}

      {view === "month" && <MonthGrid date={date} events={events} onOpen={setDetail} onCreate={canCreate ? (d) => setEditing({ start: d }) : undefined} onDrop={(k, d) => onDrop(k, d, true)} onDay={(d) => go("day", d)} />}
      {(view === "week" || view === "day") && (
        <TimeGrid
          days={view === "week" ? Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)) : [startOfDay(date)]}
          events={events}
          onOpen={setDetail}
          onCreate={canCreate ? (d) => setEditing({ start: d }) : undefined}
          onDrop={(k, d) => onDrop(k, d, false)}
          onResize={onResize}
        />
      )}
      {view === "list" && <ListView events={events} onOpen={setDetail} />}

      {view === "week" && (
        <div className="nx-card flex flex-wrap items-center gap-x-8 gap-y-3 px-6 py-4">
          <span className="mv-label">{tt("Die Woche in Zahlen")}</span>
          <Stat n={weekEvents.length} label={tt("Termine")} />
          <Stat n={mineCount} label={tt("persönlich")} />
          <Stat n={weekEvents.length - mineCount} label="geteilt" />
          <Stat n={ticketCount} label={tt("mit Ticket")} />
          <span className="ml-auto text-xs text-muted-foreground">{tt("Ziehen zum Verschieben · unteren Rand ziehen für die Dauer · Doppelklick für neuen Termin")}</span>
        </div>
      )}

      <EventDetail
        event={detail}
        selfId={selfId}
        onClose={() => setDetail(null)}
        onEdit={(e) => { setDetail(null); setEditing({ event: e }); }}
      />
      {editing && (
        <EventForm
          key={editing.event?.id ?? "new"}
          init={editing}
          users={users}
          selfId={selfId}
          tickets={tickets}
          defaultVisibility={cal === "mine" ? "PRIVATE" : "TEAM"}
          onClose={() => { setEditing(null); if (newForTicket) router.replace(url(view, date)); }}
        />
      )}
    </div>
  );
}

function nextHalfHour() {
  const d = new Date();
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
  return d;
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <span className="flex items-baseline gap-2">
      <span className="mv-num text-2xl font-semibold">{n}</span>
      <span className="text-xs text-muted-foreground">{label}</span>
    </span>
  );
}

/** Schnelleingabe wie „Type it like…“: freier Text wird zu einem Termin */
export function QuickAdd({ shared = false, onAdded, className }: { shared?: boolean; onAdded?: (date: string) => void; className?: string }) {
  const [text, setText] = useState("");
  const { run, pending } = useAction();
  const submit = () => {
    if (text.trim().length < 2) return;
    run(() => quickAddEvent({ text, shared }), {
      onSuccess: (r) => {
        setText("");
        const d = (r as { data?: { date?: string } } | undefined)?.data?.date;
        if (d) onAdded?.(d);
      },
    });
  };
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); submit(); }}
      className={cn("nx-card flex h-12 items-center gap-3 rounded-full pl-5 pr-1.5", className)}
    >
      <Sparkles className="size-4 shrink-0 text-muted-foreground" />
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={pending}
        aria-label={tt("Termin schnell eintragen")}
        placeholder={tt("Schreib es einfach: „Meeting morgen 15 Uhr“, „Support-Call Fr 14-15 Uhr #12“")}
        className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70"
      />
      <span className="hidden text-[11px] text-muted-foreground sm:inline">{shared ? "geteilt" : tt("persönlich")}</span>
      <Button type="submit" size="sm" disabled={pending || text.trim().length < 2} className="h-9 px-4">{tt("Eintragen")}</Button>
    </form>
  );
}

function MonthGrid({ date, events, onOpen, onCreate, onDrop, onDay }: {
  date: Date; events: CalEvent[]; onOpen: (e: CalEvent) => void; onCreate?: (d: Date) => void; onDrop: (key: string, d: Date) => void; onDay: (d: Date) => void;
}) {
  const start = startOfWeek(startOfMonth(date), { weekStartsOn: 1 });
  const end = endOfWeek(endOfMonth(date), { weekStartsOn: 1 });
  const days: Date[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
  const [over, setOver] = useState<string | null>(null);

  const byDay = useMemo(() => {
    const map = new Map<string, CalEvent[]>();
    for (const e of events) {
      const s = startOfDay(new Date(e.start));
      const last = new Date(new Date(e.end).getTime() - 1);
      for (let d = s; d <= last; d = addDays(d, 1)) {
        const k = format(d, "yyyy-MM-dd");
        map.set(k, [...(map.get(k) ?? []), e]);
      }
    }
    for (const list of map.values()) list.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start));
    return map;
  }, [events]);

  return (
    <div className="nx-card overflow-hidden">
      <div className="grid grid-cols-7 border-b border-white/[0.06] text-center">
        {[tt("Mo"), tt("Di"), tt("Mi"), tt("Do"), tt("Fr"), tt("Sa"), tt("So")].map((d) => <div key={d} className="mv-label py-3">{d}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const k = format(d, "yyyy-MM-dd");
          const list = byDay.get(k) ?? [];
          return (
            <div
              key={k}
              onDragOver={(e) => { e.preventDefault(); setOver(k); }}
              onDragLeave={() => setOver((o) => (o === k ? null : o))}
              onDrop={(e) => { e.preventDefault(); setOver(null); onDrop(e.dataTransfer.getData("text/plain"), d); }}
              onDoubleClick={() => onCreate?.(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 10))}
              className={cn(
                "group min-h-[78px] border-b border-r border-white/[0.05] p-1.5 transition-colors sm:min-h-[118px] [&:nth-child(7n)]:border-r-0",
                !isSameMonth(d, date) && "bg-black/20",
                over === k && "bg-brand/[0.08] shadow-[inset_0_0_0_1px_rgb(var(--accent-glow)/0.6)]",
              )}
            >
              <button onClick={() => onDay(d)} className={cn("mb-1 grid size-6 place-items-center rounded-full text-xs nx-num", isToday(d) ? "mv-accent font-semibold" : isSameMonth(d, date) ? "text-foreground/80 hover:bg-white/5" : "text-muted-foreground/50")}>
                {format(d, "d")}
              </button>
              <div className="space-y-0.5">
                {list.slice(0, 3).map((e) => (
                  <button
                    key={e.key}
                    draggable={e.canEdit}
                    onDragStart={(ev) => ev.dataTransfer.setData("text/plain", e.key)}
                    onClick={() => onOpen(e)}
                    className={cn("hidden w-full truncate rounded-md px-1.5 py-[3px] text-left text-[11.5px] leading-tight transition-opacity hover:opacity-85 sm:block", styleOf(e), e.canEdit && "cursor-grab")}
                  >
                    {!e.allDay && <span className="nx-num mr-1 opacity-70">{format(new Date(e.start), "HH:mm")}</span>}
                    {e.title}
                  </button>
                ))}
                {list.length > 0 && (
                  <div className="flex gap-0.5 sm:hidden">
                    {list.slice(0, 4).map((e) => <span key={e.key} className={cn("size-1.5 rounded-full border-l-0", styleOf(e).split(" ").find((c) => c.startsWith("bg-")))} />)}
                  </div>
                )}
                {list.length > 3 && (
                  <button onClick={() => onDay(d)} className="hidden px-1.5 text-[11px] text-muted-foreground hover:text-foreground sm:block">+{list.length - 3} {tt("weitere")}</button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TimeGrid({ days, events, onOpen, onCreate, onDrop, onResize }: {
  days: Date[]; events: CalEvent[]; onOpen: (e: CalEvent) => void; onCreate?: (d: Date) => void; onDrop: (key: string, d: Date) => void; onResize: (key: string, endDeltaMs: number) => void;
}) {
  const [now, setNow] = useState(new Date());
  // Vorschau beim Ziehen: gestrichelter, leuchtender Rahmen an der Zielposition
  const [ghost, setGhost] = useState<{ day: string; minutes: number; duration: number; key: string } | null>(null);
  const [dragKey, setDragKey] = useState<string | null>(null);
  // Dauer ziehen (unterer Rand)
  const [resize, setResize] = useState<{ key: string; startY: number; delta: number } | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    document.getElementById("cal-scroll")?.scrollTo({ top: HOUR_PX * 7.5 });
    return () => clearInterval(t);
  }, []);
  const resizeKey = resize?.key ?? null;
  const resizeStartY = resize?.startY ?? 0;
  useEffect(() => {
    if (!resizeKey) return;
    let delta = 0;
    const move = (e: PointerEvent) => {
      delta = Math.round(((e.clientY - resizeStartY) / HOUR_PX) * 60 / SNAP_MIN) * SNAP_MIN;
      setResize((r) => (r ? { ...r, delta } : r));
    };
    const up = () => {
      setResize(null);
      if (delta !== 0) onResize(resizeKey, delta * 60_000);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up, { once: true });
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
  }, [resizeKey, resizeStartY, onResize]);

  const allDay = (d: Date) => events.filter((e) => (e.allDay || new Date(e.end).getTime() - new Date(e.start).getTime() >= 86_400_000) && new Date(e.start) < addDays(d, 1) && new Date(e.end) > d);
  const timed = (d: Date) => events.filter((e) => !e.allDay && new Date(e.end).getTime() - new Date(e.start).getTime() < 86_400_000 && isSameDay(new Date(e.start), d));
  const minutesAt = (el: HTMLElement, clientY: number) => {
    const rect = el.getBoundingClientRect();
    return Math.max(0, Math.min(24 * 60 - SNAP_MIN, Math.round(((clientY - rect.top) / HOUR_PX) * 60 / SNAP_MIN) * SNAP_MIN));
  };
  const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

  return (
    <div className="nx-card overflow-hidden">
      <div className="overflow-x-auto">
        <div style={{ minWidth: days.length > 1 ? 820 : undefined }}>
          <div className="grid border-b border-white/[0.06]" style={{ gridTemplateColumns: `60px repeat(${days.length}, 1fr)` }}>
            <div />
            {days.map((d) => (
              <div key={d.toISOString()} className="px-2 pb-3 pt-4 text-center">
                <div className="mv-label">{format(d, pat("EEE"), { locale: dfLocale() }).replace(".", "")}</div>
                <div className={cn("mv-num mx-auto mt-1.5 grid size-10 place-items-center rounded-full text-[22px] font-semibold", isToday(d) ? "mv-accent mv-accent-glow" : "text-foreground/90")}>{format(d, "d")}</div>
                <div className="mt-2 space-y-1">
                  {allDay(d).map((e) => (
                    <button key={e.key} onClick={() => onOpen(e)} className={cn("block w-full truncate rounded-lg px-2 py-1 text-left text-[11px] font-medium", styleOf(e))}>{e.title}</button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div id="cal-scroll" className="relative max-h-[66svh] overflow-y-auto">
            <div className="grid" style={{ gridTemplateColumns: `60px repeat(${days.length}, 1fr)` }}>
              <div>
                {Array.from({ length: 24 }, (_, h) => (
                  <div key={h} className="relative text-right text-[10.5px] text-muted-foreground/60" style={{ height: HOUR_PX }}>
                    <span className="mv-num absolute -top-2 right-3">{h === 0 ? "" : `${String(h).padStart(2, "0")}:00`}</span>
                  </div>
                ))}
              </div>
              {days.map((d) => {
                const dayKey = format(d, "yyyy-MM-dd");
                return (
                  <div
                    key={d.toISOString()}
                    className="relative border-l border-white/[0.05]"
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (!dragKey) return;
                      const ev = events.find((x) => x.key === dragKey);
                      const duration = ev ? (new Date(ev.end).getTime() - new Date(ev.start).getTime()) / 60_000 : 60;
                      const minutes = minutesAt(e.currentTarget, e.clientY);
                      if (!ghost || ghost.day !== dayKey || ghost.minutes !== minutes) setGhost({ day: dayKey, minutes, duration, key: dragKey });
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const minutes = minutesAt(e.currentTarget, e.clientY);
                      setGhost(null);
                      setDragKey(null);
                      onDrop(e.dataTransfer.getData("text/plain"), new Date(d.getTime() + minutes * 60_000));
                    }}
                    onDoubleClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const minutes = Math.floor(((e.clientY - rect.top) / HOUR_PX) * 2) * 30;
                      onCreate?.(new Date(d.getTime() + minutes * 60_000));
                    }}
                  >
                    {Array.from({ length: 24 }, (_, h) => <div key={h} className="border-b border-white/[0.04]" style={{ height: HOUR_PX }} />)}
                    {isToday(d) && (
                      <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: ((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR_PX }}>
                        <span className="-ml-1 size-2 rounded-full bg-brand shadow-[0_0_10px_2px_rgb(var(--accent-glow)/0.6)]" />
                        <span className="h-px flex-1 bg-brand/70" />
                      </div>
                    )}
                    {ghost && ghost.day === dayKey && (
                      <div
                        className="pointer-events-none absolute inset-x-1 z-20 rounded-xl border-2 border-dashed border-brand bg-brand/[0.08] px-2 py-1 text-[11px] font-medium shadow-[0_0_30px_-4px_rgb(var(--accent-glow)/0.6)]"
                        style={{ top: (ghost.minutes / 60) * HOUR_PX, height: Math.max(24, (ghost.duration / 60) * HOUR_PX - 2) }}
                      >
                        <span className="mv-num">{hhmm(ghost.minutes)}</span>
                      </div>
                    )}
                    {layoutColumns(timed(d)).map(({ e, col, cols }) => {
                      const st = new Date(e.start);
                      const extra = resize?.key === e.key ? resize.delta : 0;
                      const top = ((st.getHours() * 60 + st.getMinutes()) / 60) * HOUR_PX;
                      const durMin = (new Date(e.end).getTime() - st.getTime()) / 60_000 + extra;
                      const height = Math.max(24, (Math.max(SNAP_MIN, durMin) / 60) * HOUR_PX - 3);
                      const endLabel = new Date(st.getTime() + Math.max(SNAP_MIN, durMin) * 60_000);
                      return (
                        <div
                          key={e.key}
                          draggable={e.canEdit && !resize}
                          onDragStart={(ev) => { ev.dataTransfer.setData("text/plain", e.key); ev.dataTransfer.effectAllowed = "move"; setDragKey(e.key); }}
                          onDragEnd={() => { setGhost(null); setDragKey(null); }}
                          onClick={() => !resize && onOpen(e)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(k) => k.key === "Enter" && onOpen(e)}
                          aria-label={`${e.title}, ${format(st, "HH:mm")}`}
                          className={cn(
                            "group absolute overflow-hidden rounded-xl px-2 py-1.5 text-left text-[11.5px] leading-tight transition-[opacity,box-shadow]",
                            styleOf(e),
                            e.canEdit && "cursor-grab active:cursor-grabbing",
                            dragKey === e.key && "opacity-35",
                          )}
                          style={{ top, height, left: `calc(${(col / cols) * 100}% + 3px)`, width: `calc(${100 / cols}% - 6px)` }}
                        >
                          <div className="flex items-center gap-1 truncate font-semibold">
                            {e.visibility === "PRIVATE" && e.kind === "event" && <Lock className="size-3 shrink-0 opacity-70" />}
                            {e.ticket && <Ticket className="size-3 shrink-0 opacity-70" />}
                            <span className="truncate">{e.title}</span>
                          </div>
                          <div className="mv-num opacity-70">{format(st, "HH:mm")} – {format(endLabel, "HH:mm")}</div>
                          {e.canEdit && (
                            <span
                              aria-hidden
                              onPointerDown={(p) => { p.stopPropagation(); p.preventDefault(); setResize({ key: e.key, startY: p.clientY, delta: 0 }); }}
                              onClick={(c) => c.stopPropagation()}
                              className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize opacity-0 transition-opacity group-hover:opacity-100"
                            >
                              <span className="mx-auto mt-0.5 block h-1 w-8 rounded-full bg-current opacity-50" />
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Überlappende Termine nebeneinander anordnen */
function layoutColumns(list: CalEvent[]) {
  const sorted = [...list].sort((a, b) => a.start.localeCompare(b.start));
  const out: { e: CalEvent; col: number; cols: number }[] = [];
  let group: { e: CalEvent; col: number }[] = [];
  let groupEnd = 0;
  const flush = () => {
    const cols = Math.max(1, ...group.map((g) => g.col + 1));
    group.forEach((g) => out.push({ ...g, cols }));
    group = [];
  };
  for (const e of sorted) {
    const s = new Date(e.start).getTime();
    if (group.length && s >= groupEnd) flush();
    const used = new Set(group.filter((g) => new Date(g.e.end).getTime() > s).map((g) => g.col));
    let col = 0;
    while (used.has(col)) col++;
    group.push({ e, col });
    groupEnd = Math.max(groupEnd, new Date(e.end).getTime());
  }
  if (group.length) flush();
  return out;
}

function ListView({ events, onOpen }: { events: CalEvent[]; onOpen: (e: CalEvent) => void }) {
  const groups = useMemo(() => {
    const m = new Map<string, CalEvent[]>();
    for (const e of [...events].sort((a, b) => a.start.localeCompare(b.start))) {
      const k = format(new Date(e.start), "yyyy-MM-dd");
      m.set(k, [...(m.get(k) ?? []), e]);
    }
    return [...m.entries()];
  }, [events]);
  if (!groups.length) return <div className="nx-card"><EmptyState icon={CalendarDays} title={tt("Keine Termine im Zeitraum")} /></div>;
  return (
    <div className="nx-card divide-y divide-border/60">
      {groups.map(([day, list]) => (
        <div key={day} className="flex flex-col gap-2 p-4 sm:flex-row sm:gap-6">
          <div className="w-40 shrink-0">
            <div className={cn("text-sm font-medium capitalize", isToday(new Date(day)) && "text-brand")}>{format(new Date(day), pat("EEEE"), { locale: dfLocale() })}</div>
            <div className="text-xs text-muted-foreground">{format(new Date(day), pat("d. MMMM yyyy"), { locale: dfLocale() })}</div>
          </div>
          <ul className="flex-1 space-y-1.5">
            {list.map((e) => (
              <li key={e.key}>
                <button onClick={() => onOpen(e)} className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm", styleOf(e))}>
                  <span className="nx-num w-24 shrink-0 text-xs opacity-80">{e.allDay ? tt("Ganztägig") : `${format(new Date(e.start), "HH:mm")} – ${format(new Date(e.end), "HH:mm")}`}</span>
                  <span className="flex-1 truncate text-foreground">{e.title}</span>
                  {e.recurrence !== "NONE" && <Repeat className="size-3.5 opacity-60" />}
                  {e.kind === "event" && <span className="hidden text-xs opacity-80 sm:inline">{LABELS.eventCategory[e.category]}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function EventDetail({ event, selfId, onClose, onEdit }: { event: CalEvent | null; selfId: string; onClose: () => void; onEdit: (e: CalEvent) => void }) {
  const { run, pending } = useAction();
  if (!event) return null;
  const s = new Date(event.start);
  const e = new Date(event.end);
  const amInvited = event.participants.some((p) => p.userId === selfId);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            {event.kind === "event" ? <Pill tone="brand">{LABELS.eventCategory[event.category]}</Pill> : <Pill>{tt("Abwesenheit")}</Pill>}
            {event.kind === "event" && <StatusPill status={event.status} label={LABELS.eventStatus[event.status]} />}
            {event.kind === "event" && (event.visibility === "PRIVATE" ? <Pill><Lock className="size-3" /> {tt("Persönlich")}</Pill> : <Pill><Users className="size-3" /> {tt("Geteilt")}</Pill>)}
          </div>
          <DialogTitle className="mt-2 text-xl">{event.title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <p className="flex items-center gap-2 text-muted-foreground"><Clock className="size-4" />
            {event.allDay ? tt("{0} · ganztägig", format(s, pat("EEEE, d. MMMM"), { locale: dfLocale() })) : tt("{0} – {1} Uhr", format(s, pat("EEEE, d. MMMM · HH:mm"), { locale: dfLocale() }), format(e, isSameDay(s, e) ? "HH:mm" : pat("d. MMM HH:mm"), { locale: dfLocale() }))}
          </p>
          {event.recurrence !== "NONE" && (
            <p className="flex items-center gap-2 text-muted-foreground"><Repeat className="size-4" />
              {event.recurrenceInterval > 1 ? tt("Alle {0} · ", event.recurrenceInterval) : ""}{LABELS.recurrence[event.recurrence]}{event.recurrenceUntil ? tt(" bis {0}", fmtDate(event.recurrenceUntil)) : ""}
            </p>
          )}
          {event.location && <p className="flex items-center gap-2 text-muted-foreground"><MapPin className="size-4" />{event.location}</p>}
          {event.ticket && (
            <Link href={`/tickets/${event.ticket.number}`} className="mv-chip flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-white/[0.1]">
              <Ticket className="size-4 shrink-0" />
              <span className="mv-num text-xs text-muted-foreground">#{event.ticket.number}</span>
              <span className="min-w-0 truncate">{event.ticket.subject}</span>
              <span className="ml-auto text-xs text-muted-foreground">{tt("Ticket öffnen →")}</span>
            </Link>
          )}
          {event.ticket?.rsvp && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">{tt("Antwort des Kunden:")} <RsvpPill rsvp={event.ticket.rsvp} /></p>
          )}
          {event.description && <p className="whitespace-pre-wrap rounded-lg bg-white/[0.03] p-3">{event.description}</p>}
          {event.participants.length > 0 && (
            <div>
              <p className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground"><Users className="size-3.5" /> {tt("Teilnehmer (")}{event.participants.length})</p>
              <ul className="space-y-1.5">
                {event.participants.map((p) => (
                  <li key={p.userId} className="flex items-center justify-between">
                    <span>{p.name}</span>
                    <StatusPill status={p.status} label={LABELS.participantStatus[p.status]} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          {event.creator && <p className="text-xs text-muted-foreground">{tt("Erstellt von")} {event.creator.name}</p>}
        </div>
        {(amInvited || event.canEdit) && (
          <div className="flex flex-wrap items-center gap-2 border-t pt-4">
            {amInvited && (["ACCEPTED", "TENTATIVE", "DECLINED"] as const).map((st) => (
              <Button key={st} size="sm" variant={event.myStatus === st ? "default" : "outline"} disabled={pending} className="rounded-full"
                onClick={() => run(() => respondEvent({ eventId: event.id, status: st }), { onSuccess: onClose })}>
                {{ ACCEPTED: tt("Zusagen"), TENTATIVE: tt("Vielleicht"), DECLINED: tt("Absagen") }[st]}
              </Button>
            ))}
            {event.canEdit && (
              <div className="ml-auto flex gap-2">
                <Button size="sm" variant="outline" className="rounded-full" onClick={() => onEdit(event)}><Pencil /> {tt("Bearbeiten")}</Button>
                <ConfirmDialogTrigger
                  title={tt("Termin löschen?")}
                  description={event.recurrence !== "NONE" ? tt("Die gesamte Terminserie wird gelöscht.") : tt("Teilnehmer werden benachrichtigt.")}
                  confirmLabel={tt("Löschen")}
                  onConfirm={() => run(() => deleteEvent({ id: event.id }), { onSuccess: onClose })}
                >
                  <Button size="sm" variant="destructive" className="rounded-full"><Trash2 /></Button>
                </ConfirmDialogTrigger>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function EventForm({ init, users, selfId, tickets, defaultVisibility, onClose }: {
  init: { event?: CalEvent; start?: Date; ticketId?: string }; users: { id: string; name: string }[]; selfId: string;
  tickets: { id: string; label: string }[]; defaultVisibility: "PRIVATE" | "TEAM"; onClose: () => void;
}) {
  const ev = init.event;
  const defStart = ev ? new Date(ev.seriesStart) : init.start ?? new Date();
  const defEnd = ev ? new Date(ev.seriesEnd) : new Date(defStart.getTime() + 60 * 60_000);
  const [allDay, setAllDay] = useState(ev?.allDay ?? false);
  const [recurrence, setRecurrence] = useState<string>(ev?.recurrence ?? "NONE");
  const [participants, setParticipants] = useState<Set<string>>(new Set(ev?.participants.map((p) => p.userId) ?? [selfId]));
  const [filter, setFilter] = useState("");
  const [ticketSel, setTicketSel] = useState(ev?.ticket?.id ?? init.ticketId ?? "");
  const { run, pending } = useAction();

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      wide
      title={ev ? tt("Termin bearbeiten") : tt("Neuer Termin")}
      description={ev?.recurrence && ev.recurrence !== "NONE" ? tt("Änderungen gelten für die gesamte Serie.") : undefined}
      pending={pending}
      onSubmit={(fd) => {
        const startRaw = String(fd.get("start"));
        const endRaw = String(fd.get("end"));
        const startAt = allDay ? new Date(`${startRaw.slice(0, 10)}T00:00`) : new Date(startRaw);
        const endAt = allDay ? addDays(new Date(`${endRaw.slice(0, 10)}T00:00`), 1) : new Date(endRaw);
        const until = String(fd.get("recurrenceUntil") ?? "");
        const reminder = String(fd.get("reminderMinutes") ?? "");
        run(
          () => saveEvent({
            id: ev?.id,
            title: String(fd.get("title")),
            description: String(fd.get("description") ?? "") || undefined,
            location: String(fd.get("location") ?? "") || undefined,
            startAt, endAt, allDay,
            category: fd.get("category") as never,
            visibility: (ticketSel ? "TEAM" : fd.get("visibility")) as never,
            status: fd.get("status") as never,
            recurrence: recurrence as never,
            recurrenceInterval: Number(fd.get("recurrenceInterval") ?? 1),
            recurrenceUntil: until ? new Date(`${until}T23:59`) : undefined,
            reminderMinutes: reminder ? Number(reminder) : undefined,
            notifyDiscord: fd.get("notifyDiscord") === "on",
            participantIds: [...participants],
            ...(tickets.length || ev?.ticket ? { ticketId: String(fd.get("ticketId") ?? "") } : {}),
          }),
          { onSuccess: onClose },
        );
      }}
    >
      <FormRow label={tt("Titel *")}><Input name="title" required defaultValue={ev?.title} autoFocus /></FormRow>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormRow label={tt("Beginn *")}>
          <Input key={`s${allDay}`} name="start" type={allDay ? "date" : "datetime-local"} required defaultValue={allDay ? format(defStart, "yyyy-MM-dd") : toLocalInput(defStart)} />
        </FormRow>
        <FormRow label={tt("Ende *")}>
          <Input key={`e${allDay}`} name="end" type={allDay ? "date" : "datetime-local"} required defaultValue={allDay ? format(ev?.allDay ? addDays(defEnd, -1) : defEnd, "yyyy-MM-dd") : toLocalInput(defEnd)} />
        </FormRow>
      </div>
      <label className="flex items-center gap-2 text-sm"><Checkbox checked={allDay} onCheckedChange={(v) => setAllDay(!!v)} /> {tt("Ganztägig")}</label>
      <div className="grid gap-4 sm:grid-cols-3">
        <FormRow label={tt("Kategorie")}>
          <NativeSelect name="category" defaultValue={ev?.category ?? "MEETING"}>
            {Object.entries(LABELS.eventCategory).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </NativeSelect>
        </FormRow>
        <FormRow label={tt("Kalender")}>
          {ticketSel ? (
            <NativeSelect key="ticket-vis" name="visibility" value="TEAM" disabled title={tt("Ticket-Termine sind immer geteilt")}>
              <option value="TEAM">{tt("Geteilt (Ticket-Termin)")}</option>
            </NativeSelect>
          ) : (
            <NativeSelect key="vis" name="visibility" defaultValue={ev?.visibility ?? defaultVisibility}>
              <option value="TEAM">{tt("Geteilt (Team-Kalender)")}</option>
              <option value="PRIVATE">{tt("Persönlich (nur ich & Teilnehmer)")}</option>
            </NativeSelect>
          )}
        </FormRow>
        <FormRow label="Status">
          <NativeSelect name="status" defaultValue={ev?.status ?? "PLANNED"}>
            {Object.entries(LABELS.eventStatus).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </NativeSelect>
        </FormRow>
      </div>
      {(tickets.length > 0 || ev?.ticket) && (
        <FormRow label={tt("Verknüpftes Ticket")} hint={tt("Ticket-Termine sind immer geteilt. Am Termintag pingt der Bot Ersteller und Bearbeiter im Ticketkanal.")}>
          <NativeSelect name="ticketId" value={ticketSel} onChange={(e) => setTicketSel(e.target.value)}>
            <option value="">{tt("— kein Ticket —")}</option>
            {ev?.ticket && !tickets.some((t) => t.id === ev.ticket!.id) && <option value={ev.ticket.id}>#{ev.ticket.number} · {ev.ticket.subject}</option>}
            {tickets.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </NativeSelect>
        </FormRow>
      )}
      <FormRow label={tt("Ort / Kanal")}><Input name="location" defaultValue={ev?.location ?? ""} placeholder={tt("z. B. Discord – Besprechung 1")} /></FormRow>
      <FormRow label={tt("Beschreibung")}><Textarea name="description" rows={3} defaultValue={ev?.description ?? ""} /></FormRow>

      <div className="grid gap-4 sm:grid-cols-3">
        <FormRow label={tt("Wiederholung")}>
          <NativeSelect value={recurrence} onChange={(e) => setRecurrence(e.target.value)}>
            {Object.entries(LABELS.recurrence).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </NativeSelect>
        </FormRow>
        {recurrence !== "NONE" && (
          <>
            <FormRow label={tt("Intervall")}><Input type="number" name="recurrenceInterval" min={1} max={52} defaultValue={ev?.recurrenceInterval ?? 1} /></FormRow>
            <FormRow label={tt("Endet am")}><Input type="date" name="recurrenceUntil" defaultValue={ev?.recurrenceUntil ? format(new Date(ev.recurrenceUntil), "yyyy-MM-dd") : ""} /></FormRow>
          </>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormRow label={tt("Erinnerung")}>
          <NativeSelect name="reminderMinutes" defaultValue={ev?.reminderMinutes?.toString() ?? "30"}>
            <option value="">{tt("Keine")}</option>
            <option value="10">{tt("10 Minuten vorher")}</option>
            <option value="30">{tt("30 Minuten vorher")}</option>
            <option value="60">{tt("1 Stunde vorher")}</option>
            <option value="1440">{tt("1 Tag vorher")}</option>
          </NativeSelect>
        </FormRow>
        <label className="flex items-end gap-2 pb-2 text-sm">
          <Checkbox name="notifyDiscord" defaultChecked={ev?.notifyDiscord ?? true} /> {tt("In Discord ankündigen & erinnern")}
        </label>
      </div>

      <FormRow label={tt("Teilnehmer ({0})", participants.size)}>
        <Input placeholder={tt("Filtern …")} value={filter} onChange={(e) => setFilter(e.target.value)} className="mb-2 h-8" />
        <div className="max-h-40 space-y-0.5 overflow-y-auto rounded-lg border p-1.5">
          {users.filter((u) => u.name.toLowerCase().includes(filter.toLowerCase())).map((u) => (
            <label key={u.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-white/[0.03]">
              <Checkbox
                checked={participants.has(u.id)}
                onCheckedChange={(v) => setParticipants((prev) => { const n = new Set(prev); if (v) n.add(u.id); else n.delete(u.id); return n; })}
              />
              {u.name}{u.id === selfId && <span className="text-xs text-muted-foreground">{tt("(ich)")}</span>}
            </label>
          ))}
        </div>
      </FormRow>
    </FormDialog>
  );
}
