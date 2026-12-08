"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  addDays, addMonths, addWeeks, differenceInCalendarDays, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, isToday, startOfDay,
  startOfMonth, startOfWeek,
} from "date-fns";
import { de } from "date-fns/locale";
import { CalendarDays, ChevronLeft, ChevronRight, Clock, MapPin, Pencil, Plus, Repeat, Trash2, Users } from "lucide-react";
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
import { deleteEvent, moveEvent, respondEvent, saveEvent } from "./actions";

export type ViewMode = "month" | "week" | "day" | "list";
export type CalEvent = {
  key: string; id: string; title: string; description: string | null; location: string | null; start: string; end: string;
  seriesStart: string; seriesEnd: string; allDay: boolean; category: keyof typeof LABELS.eventCategory; visibility: "PRIVATE" | "TEAM";
  status: keyof typeof LABELS.eventStatus; recurrence: keyof typeof LABELS.recurrence; recurrenceInterval: number; recurrenceUntil: string | null;
  reminderMinutes: number | null; notifyDiscord: boolean; creator: { id: string; name: string } | null;
  participants: { userId: string; name: string; status: keyof typeof LABELS.participantStatus }[]; myStatus: string | null; canEdit: boolean;
  kind: "event" | "absence";
};

const CAT_STYLE: Record<string, string> = {
  MEETING: "border-l-[#4f8cff] bg-[#4f8cff]/12 text-[#b9d0ff]",
  TEAM_EVENT: "border-l-[#2fc77a] bg-[#2fc77a]/12 text-[#9be6bd]",
  INTERVIEW: "border-l-[#a78bfa] bg-[#a78bfa]/12 text-[#d3c5fd]",
  INTERNAL: "border-l-[#f5a524] bg-[#f5a524]/12 text-[#fbd38d]",
  OTHER: "border-l-slate-400 bg-slate-400/10 text-slate-300",
  ABSENCE: "border-l-white/20 bg-[repeating-linear-gradient(135deg,rgb(255_255_255/0.04)_0_6px,transparent_6px_12px)] text-muted-foreground",
};
const styleOf = (e: CalEvent) => (e.kind === "absence" ? CAT_STYLE.ABSENCE : CAT_STYLE[e.category]) + (e.status === "CANCELLED" ? " line-through opacity-60" : "");

const HOUR_PX = 48;
const toLocalInput = (d: Date) => format(d, "yyyy-MM-dd'T'HH:mm");

export function CalendarView({ view, anchor, events, users, canCreate, selfId, openEventId }: {
  view: ViewMode; anchor: string; events: CalEvent[]; users: { id: string; name: string }[]; canCreate: boolean; selfId: string; openEventId: string | null;
}) {
  const router = useRouter();
  const date = new Date(anchor);
  const [detail, setDetail] = useState<CalEvent | null>(null);
  const [editing, setEditing] = useState<{ event?: CalEvent; start?: Date } | null>(null);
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

  const go = (v: ViewMode, d: Date) => router.push(`/calendar?view=${v}&date=${format(d, "yyyy-MM-dd")}`);
  const shift = (dir: 1 | -1) => {
    const d = view === "month" ? addMonths(date, dir) : view === "week" ? addWeeks(date, dir) : view === "day" ? addDays(date, dir) : addDays(date, dir * 30);
    go(view, d);
  };
  const title =
    view === "month" ? format(date, "MMMM yyyy", { locale: de })
      : view === "week" ? `KW ${format(date, "I")} · ${format(startOfWeek(date, { weekStartsOn: 1 }), "d. MMM", { locale: de })} – ${format(endOfWeek(date, { weekStartsOn: 1 }), "d. MMM yyyy", { locale: de })}`
        : view === "day" ? format(date, "EEEE, d. MMMM yyyy", { locale: de })
          : `Ab ${format(date, "d. MMMM yyyy", { locale: de })}`;

  const onDrop = (key: string, target: Date, keepTime: boolean) => {
    const ev = events.find((e) => e.key === key);
    if (!ev || !ev.canEdit) return;
    const start = new Date(ev.start);
    let delta: number;
    if (keepTime) delta = differenceInCalendarDays(target, start) * 86_400_000;
    else delta = target.getTime() - start.getTime();
    if (delta !== 0) run(() => moveEvent({ id: ev.id, deltaMs: delta }));
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" className="rounded-full" onClick={() => shift(-1)} aria-label="Zurück"><ChevronLeft /></Button>
          <Button variant="outline" size="icon" className="rounded-full" onClick={() => shift(1)} aria-label="Weiter"><ChevronRight /></Button>
          <Button variant="outline" className="rounded-full" onClick={() => go(view, new Date())}>Heute</Button>
          <h1 className="ml-2 text-xl font-semibold capitalize tracking-[-0.02em] sm:text-2xl">{title}</h1>
        </div>
        <div className="flex items-center gap-2 lg:ml-auto">
          <div className="inline-flex rounded-full border bg-card p-0.5">
            {(["day", "week", "month", "list"] as const).map((v) => (
              <button
                key={v}
                onClick={() => go(v, date)}
                className={cn("rounded-full px-3.5 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground", view === v && "bg-white/[0.08] text-foreground")}
              >
                {{ day: "Tag", week: "Woche", month: "Monat", list: "Liste" }[v]}
              </button>
            ))}
          </div>
          {canCreate && <Button className="rounded-full" onClick={() => setEditing({ start: date })}><Plus /> Termin</Button>}
        </div>
      </div>

      {view === "month" && <MonthGrid date={date} events={events} onOpen={setDetail} onCreate={canCreate ? (d) => setEditing({ start: d }) : undefined} onDrop={(k, d) => onDrop(k, d, true)} onDay={(d) => go("day", d)} />}
      {(view === "week" || view === "day") && (
        <TimeGrid
          days={view === "week" ? Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(date, { weekStartsOn: 1 }), i)) : [startOfDay(date)]}
          events={events}
          onOpen={setDetail}
          onCreate={canCreate ? (d) => setEditing({ start: d }) : undefined}
          onDrop={(k, d) => onDrop(k, d, false)}
        />
      )}
      {view === "list" && <ListView events={events} onOpen={setDetail} />}

      <EventDetail
        event={detail}
        selfId={selfId}
        onClose={() => setDetail(null)}
        onEdit={(e) => { setDetail(null); setEditing({ event: e }); }}
      />
      {editing && <EventForm key={editing.event?.id ?? "new"} init={editing} users={users} selfId={selfId} onClose={() => setEditing(null)} />}
    </div>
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
      <div className="grid grid-cols-7 border-b text-center text-[11px] font-medium text-muted-foreground">
        {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((d) => <div key={d} className="py-2.5">{d}</div>)}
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
                "group min-h-[78px] border-b border-r border-border/60 p-1.5 transition-colors sm:min-h-[118px] [&:nth-child(7n)]:border-r-0",
                !isSameMonth(d, date) && "bg-black/20",
                over === k && "bg-brand/10",
              )}
            >
              <button onClick={() => onDay(d)} className={cn("mb-1 grid size-6 place-items-center rounded-full text-xs nx-num", isToday(d) ? "bg-brand font-semibold text-white" : isSameMonth(d, date) ? "text-foreground/80 hover:bg-white/5" : "text-muted-foreground/50")}>
                {format(d, "d")}
              </button>
              <div className="space-y-0.5">
                {list.slice(0, 3).map((e) => (
                  <button
                    key={e.key}
                    draggable={e.canEdit}
                    onDragStart={(ev) => ev.dataTransfer.setData("text/plain", e.key)}
                    onClick={() => onOpen(e)}
                    className={cn("hidden w-full truncate rounded-[5px] border-l-2 px-1.5 py-[3px] text-left text-[11.5px] leading-tight transition-opacity hover:opacity-85 sm:block", styleOf(e), e.canEdit && "cursor-grab")}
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
                  <button onClick={() => onDay(d)} className="hidden px-1.5 text-[11px] text-muted-foreground hover:text-foreground sm:block">+{list.length - 3} weitere</button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TimeGrid({ days, events, onOpen, onCreate, onDrop }: {
  days: Date[]; events: CalEvent[]; onOpen: (e: CalEvent) => void; onCreate?: (d: Date) => void; onDrop: (key: string, d: Date) => void;
}) {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    document.getElementById("cal-scroll")?.scrollTo({ top: HOUR_PX * 7.5 });
    return () => clearInterval(t);
  }, []);
  const allDay = (d: Date) => events.filter((e) => (e.allDay || new Date(e.end).getTime() - new Date(e.start).getTime() >= 86_400_000) && new Date(e.start) < addDays(d, 1) && new Date(e.end) > d);
  const timed = (d: Date) => events.filter((e) => !e.allDay && new Date(e.end).getTime() - new Date(e.start).getTime() < 86_400_000 && isSameDay(new Date(e.start), d));

  return (
    <div className="nx-card overflow-hidden">
      <div className="overflow-x-auto">
        <div style={{ minWidth: days.length > 1 ? 760 : undefined }}>
          <div className="grid border-b" style={{ gridTemplateColumns: `56px repeat(${days.length}, 1fr)` }}>
            <div />
            {days.map((d) => (
              <div key={d.toISOString()} className="border-l border-border/60 px-2 py-2.5 text-center">
                <div className="text-[11px] uppercase text-muted-foreground">{format(d, "EEE", { locale: de })}</div>
                <div className={cn("nx-num mx-auto mt-0.5 grid size-8 place-items-center rounded-full text-lg font-semibold", isToday(d) && "bg-brand text-white")}>{format(d, "d")}</div>
                <div className="mt-1 space-y-0.5">
                  {allDay(d).map((e) => (
                    <button key={e.key} onClick={() => onOpen(e)} className={cn("block w-full truncate rounded-[5px] border-l-2 px-1.5 py-0.5 text-left text-[11px]", styleOf(e))}>{e.title}</button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div id="cal-scroll" className="relative max-h-[68svh] overflow-y-auto">
            <div className="grid" style={{ gridTemplateColumns: `56px repeat(${days.length}, 1fr)` }}>
              <div>
                {Array.from({ length: 24 }, (_, h) => (
                  <div key={h} className="relative text-right text-[10.5px] text-muted-foreground/70" style={{ height: HOUR_PX }}>
                    <span className="absolute -top-2 right-2 nx-num">{h === 0 ? "" : `${String(h).padStart(2, "0")}:00`}</span>
                  </div>
                ))}
              </div>
              {days.map((d) => (
                <div
                  key={d.toISOString()}
                  className="relative border-l border-border/60"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const rect = e.currentTarget.getBoundingClientRect();
                    const minutes = Math.round(((e.clientY - rect.top) / HOUR_PX) * 60 / 15) * 15;
                    onDrop(e.dataTransfer.getData("text/plain"), new Date(d.getTime() + minutes * 60_000));
                  }}
                  onDoubleClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const minutes = Math.floor(((e.clientY - rect.top) / HOUR_PX) * 2) * 30;
                    onCreate?.(new Date(d.getTime() + minutes * 60_000));
                  }}
                >
                  {Array.from({ length: 24 }, (_, h) => <div key={h} className="border-b border-border/40" style={{ height: HOUR_PX }} />)}
                  {isToday(d) && (
                    <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: ((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR_PX }}>
                      <span className="-ml-1 size-2 rounded-full bg-destructive" />
                      <span className="h-px flex-1 bg-destructive" />
                    </div>
                  )}
                  {layoutColumns(timed(d)).map(({ e, col, cols }) => {
                    const s = new Date(e.start);
                    const top = ((s.getHours() * 60 + s.getMinutes()) / 60) * HOUR_PX;
                    const height = Math.max(22, ((new Date(e.end).getTime() - s.getTime()) / 3_600_000) * HOUR_PX - 2);
                    return (
                      <button
                        key={e.key}
                        draggable={e.canEdit}
                        onDragStart={(ev) => ev.dataTransfer.setData("text/plain", e.key)}
                        onClick={() => onOpen(e)}
                        className={cn("absolute overflow-hidden rounded-md border-l-2 px-1.5 py-1 text-left text-[11.5px] leading-tight shadow-sm", styleOf(e))}
                        style={{ top, height, left: `calc(${(col / cols) * 100}% + 2px)`, width: `calc(${100 / cols}% - 4px)` }}
                      >
                        <div className="truncate font-medium">{e.title}</div>
                        <div className="nx-num opacity-70">{format(s, "HH:mm")} – {format(new Date(e.end), "HH:mm")}</div>
                      </button>
                    );
                  })}
                </div>
              ))}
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
  if (!groups.length) return <div className="nx-card"><EmptyState icon={CalendarDays} title="Keine Termine im Zeitraum" /></div>;
  return (
    <div className="nx-card divide-y divide-border/60">
      {groups.map(([day, list]) => (
        <div key={day} className="flex flex-col gap-2 p-4 sm:flex-row sm:gap-6">
          <div className="w-40 shrink-0">
            <div className={cn("text-sm font-medium capitalize", isToday(new Date(day)) && "text-brand")}>{format(new Date(day), "EEEE", { locale: de })}</div>
            <div className="text-xs text-muted-foreground">{format(new Date(day), "d. MMMM yyyy", { locale: de })}</div>
          </div>
          <ul className="flex-1 space-y-1.5">
            {list.map((e) => (
              <li key={e.key}>
                <button onClick={() => onOpen(e)} className={cn("flex w-full items-center gap-3 rounded-lg border-l-2 px-3 py-2 text-left text-sm", styleOf(e))}>
                  <span className="nx-num w-24 shrink-0 text-xs opacity-80">{e.allDay ? "Ganztägig" : `${format(new Date(e.start), "HH:mm")} – ${format(new Date(e.end), "HH:mm")}`}</span>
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
            {event.kind === "event" ? <Pill tone="brand">{LABELS.eventCategory[event.category]}</Pill> : <Pill>Abwesenheit</Pill>}
            {event.kind === "event" && <StatusPill status={event.status} label={LABELS.eventStatus[event.status]} />}
            {event.visibility === "PRIVATE" && <Pill tone="violet">Privat</Pill>}
          </div>
          <DialogTitle className="mt-2 text-xl">{event.title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <p className="flex items-center gap-2 text-muted-foreground"><Clock className="size-4" />
            {event.allDay ? `${format(s, "EEEE, d. MMMM", { locale: de })} · ganztägig` : `${format(s, "EEEE, d. MMMM · HH:mm", { locale: de })} – ${format(e, isSameDay(s, e) ? "HH:mm" : "d. MMM HH:mm", { locale: de })} Uhr`}
          </p>
          {event.recurrence !== "NONE" && (
            <p className="flex items-center gap-2 text-muted-foreground"><Repeat className="size-4" />
              {event.recurrenceInterval > 1 ? `Alle ${event.recurrenceInterval} · ` : ""}{LABELS.recurrence[event.recurrence]}{event.recurrenceUntil ? ` bis ${format(new Date(event.recurrenceUntil), "dd.MM.yyyy")}` : ""}
            </p>
          )}
          {event.location && <p className="flex items-center gap-2 text-muted-foreground"><MapPin className="size-4" />{event.location}</p>}
          {event.description && <p className="whitespace-pre-wrap rounded-lg bg-white/[0.03] p-3">{event.description}</p>}
          {event.participants.length > 0 && (
            <div>
              <p className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground"><Users className="size-3.5" /> Teilnehmer ({event.participants.length})</p>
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
          {event.creator && <p className="text-xs text-muted-foreground">Erstellt von {event.creator.name}</p>}
        </div>
        {(amInvited || event.canEdit) && (
          <div className="flex flex-wrap items-center gap-2 border-t pt-4">
            {amInvited && (["ACCEPTED", "TENTATIVE", "DECLINED"] as const).map((st) => (
              <Button key={st} size="sm" variant={event.myStatus === st ? "default" : "outline"} disabled={pending} className="rounded-full"
                onClick={() => run(() => respondEvent({ eventId: event.id, status: st }), { onSuccess: onClose })}>
                {{ ACCEPTED: "Zusagen", TENTATIVE: "Vielleicht", DECLINED: "Absagen" }[st]}
              </Button>
            ))}
            {event.canEdit && (
              <div className="ml-auto flex gap-2">
                <Button size="sm" variant="outline" className="rounded-full" onClick={() => onEdit(event)}><Pencil /> Bearbeiten</Button>
                <ConfirmDialogTrigger
                  title="Termin löschen?"
                  description={event.recurrence !== "NONE" ? "Die gesamte Terminserie wird gelöscht." : "Teilnehmer werden benachrichtigt."}
                  confirmLabel="Löschen"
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

function EventForm({ init, users, selfId, onClose }: { init: { event?: CalEvent; start?: Date }; users: { id: string; name: string }[]; selfId: string; onClose: () => void }) {
  const ev = init.event;
  const defStart = ev ? new Date(ev.seriesStart) : init.start ?? new Date();
  const defEnd = ev ? new Date(ev.seriesEnd) : new Date(defStart.getTime() + 60 * 60_000);
  const [allDay, setAllDay] = useState(ev?.allDay ?? false);
  const [recurrence, setRecurrence] = useState<string>(ev?.recurrence ?? "NONE");
  const [participants, setParticipants] = useState<Set<string>>(new Set(ev?.participants.map((p) => p.userId) ?? [selfId]));
  const [filter, setFilter] = useState("");
  const { run, pending } = useAction();

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      wide
      title={ev ? "Termin bearbeiten" : "Neuer Termin"}
      description={ev?.recurrence && ev.recurrence !== "NONE" ? "Änderungen gelten für die gesamte Serie." : undefined}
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
            visibility: fd.get("visibility") as never,
            status: fd.get("status") as never,
            recurrence: recurrence as never,
            recurrenceInterval: Number(fd.get("recurrenceInterval") ?? 1),
            recurrenceUntil: until ? new Date(`${until}T23:59`) : undefined,
            reminderMinutes: reminder ? Number(reminder) : undefined,
            notifyDiscord: fd.get("notifyDiscord") === "on",
            participantIds: [...participants],
          }),
          { onSuccess: onClose },
        );
      }}
    >
      <FormRow label="Titel *"><Input name="title" required defaultValue={ev?.title} autoFocus /></FormRow>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormRow label="Beginn *">
          <Input key={`s${allDay}`} name="start" type={allDay ? "date" : "datetime-local"} required defaultValue={allDay ? format(defStart, "yyyy-MM-dd") : toLocalInput(defStart)} />
        </FormRow>
        <FormRow label="Ende *">
          <Input key={`e${allDay}`} name="end" type={allDay ? "date" : "datetime-local"} required defaultValue={allDay ? format(ev?.allDay ? addDays(defEnd, -1) : defEnd, "yyyy-MM-dd") : toLocalInput(defEnd)} />
        </FormRow>
      </div>
      <label className="flex items-center gap-2 text-sm"><Checkbox checked={allDay} onCheckedChange={(v) => setAllDay(!!v)} /> Ganztägig</label>
      <div className="grid gap-4 sm:grid-cols-3">
        <FormRow label="Kategorie">
          <NativeSelect name="category" defaultValue={ev?.category ?? "MEETING"}>
            {Object.entries(LABELS.eventCategory).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </NativeSelect>
        </FormRow>
        <FormRow label="Sichtbarkeit">
          <NativeSelect name="visibility" defaultValue={ev?.visibility ?? "TEAM"}>
            <option value="TEAM">Öffentlich (Team)</option>
            <option value="PRIVATE">Privat (nur Teilnehmer)</option>
          </NativeSelect>
        </FormRow>
        <FormRow label="Status">
          <NativeSelect name="status" defaultValue={ev?.status ?? "PLANNED"}>
            {Object.entries(LABELS.eventStatus).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </NativeSelect>
        </FormRow>
      </div>
      <FormRow label="Ort / Kanal"><Input name="location" defaultValue={ev?.location ?? ""} placeholder="z. B. Discord – Besprechung 1" /></FormRow>
      <FormRow label="Beschreibung"><Textarea name="description" rows={3} defaultValue={ev?.description ?? ""} /></FormRow>

      <div className="grid gap-4 sm:grid-cols-3">
        <FormRow label="Wiederholung">
          <NativeSelect value={recurrence} onChange={(e) => setRecurrence(e.target.value)}>
            {Object.entries(LABELS.recurrence).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </NativeSelect>
        </FormRow>
        {recurrence !== "NONE" && (
          <>
            <FormRow label="Intervall"><Input type="number" name="recurrenceInterval" min={1} max={52} defaultValue={ev?.recurrenceInterval ?? 1} /></FormRow>
            <FormRow label="Endet am"><Input type="date" name="recurrenceUntil" defaultValue={ev?.recurrenceUntil ? format(new Date(ev.recurrenceUntil), "yyyy-MM-dd") : ""} /></FormRow>
          </>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormRow label="Erinnerung">
          <NativeSelect name="reminderMinutes" defaultValue={ev?.reminderMinutes?.toString() ?? "30"}>
            <option value="">Keine</option>
            <option value="10">10 Minuten vorher</option>
            <option value="30">30 Minuten vorher</option>
            <option value="60">1 Stunde vorher</option>
            <option value="1440">1 Tag vorher</option>
          </NativeSelect>
        </FormRow>
        <label className="flex items-end gap-2 pb-2 text-sm">
          <Checkbox name="notifyDiscord" defaultChecked={ev?.notifyDiscord ?? true} /> In Discord ankündigen & erinnern
        </label>
      </div>

      <FormRow label={`Teilnehmer (${participants.size})`}>
        <Input placeholder="Filtern …" value={filter} onChange={(e) => setFilter(e.target.value)} className="mb-2 h-8" />
        <div className="max-h-40 space-y-0.5 overflow-y-auto rounded-lg border p-1.5">
          {users.filter((u) => u.name.toLowerCase().includes(filter.toLowerCase())).map((u) => (
            <label key={u.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-white/[0.03]">
              <Checkbox
                checked={participants.has(u.id)}
                onCheckedChange={(v) => setParticipants((prev) => { const n = new Set(prev); if (v) n.add(u.id); else n.delete(u.id); return n; })}
              />
              {u.name}{u.id === selfId && <span className="text-xs text-muted-foreground">(ich)</span>}
            </label>
          ))}
        </div>
      </FormRow>
    </FormDialog>
  );
}
