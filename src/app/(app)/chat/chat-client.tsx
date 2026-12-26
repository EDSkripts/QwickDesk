"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { t, intlLocale } from "@/lib/i18n";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Archive, ArrowLeft, Check, CheckCheck, Hash, Loader2, Lock, MessageSquarePlus, Pencil, Search, SendHorizontal, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmButton } from "@/components/common/form";
import { ChannelDialog, type TeamUser } from "./channel-dialog";
import { useAction } from "@/components/common/use-action";
import { UserAvatar } from "@/components/common/user-avatar";
import { EmojiPicker } from "@/components/common/emoji-picker";
import { CHAT_MAX, chatParts } from "@/lib/chat";
import { insertAt } from "@/lib/emojis";
import { fmtDay, fmtTime, initials } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ChatLast, ChatMsg } from "@/lib/server/chat";
import { archiveChannel, createChannel, deleteChat, editChat, sendChat, updateChannel } from "./actions";

type Channel = { id: string; name: string; description: string | null; private: boolean; memberCount: number; memberIds: string[] };
const POLL_MS = 3000;

/** Uhrzeit in der Chatliste: heute → 14:05, gestern → Gestern, sonst Datum */
function listTime(iso: string) {
  const d = new Date(iso);
  const day = fmtDay(d);
  if (day === t("Heute")) return fmtTime(d);
  if (day === t("Gestern")) return t("Gestern");
  return d.toLocaleDateString(intlLocale(), { day: "2-digit", month: "2-digit", year: "2-digit" });
}

/** Kanal-Avatar: Initialen auf dezentem Verlauf, Schloss bei privaten Chats */
function ChannelAvatar({ c, size = "md" }: { c: Channel; size?: "md" | "sm" }) {
  return (
    <span className={cn("relative grid shrink-0 place-items-center rounded-full border border-white/10 bg-gradient-to-br from-white/[0.14] to-white/[0.03] font-semibold text-foreground/90", size === "md" ? "size-12 text-sm" : "size-10 text-xs")}>
      {initials(c.name) || <Hash className="size-4" />}
      {c.private && (
        <span className="absolute -right-0.5 -bottom-0.5 grid size-4.5 place-items-center rounded-full border border-background bg-[#1b1b1e]" title={t("Privater Chat")}>
          <Lock className="size-2.5" />
        </span>
      )}
    </span>
  );
}

function Body({ text, me, mine }: { text: string; me: string; mine: boolean }) {
  return (
    <>
      {chatParts(text).map((p, i) => {
        if (p.t === "link") return <a key={i} href={p.v} target="_blank" rel="noopener noreferrer nofollow" className={cn("break-all underline underline-offset-2", mine ? "" : "text-sky-300")}>{p.v}</a>;
        if (p.t === "code") return <code key={i} className={cn("rounded px-1 py-px font-mono text-[0.9em]", mine ? "bg-black/15" : "bg-white/10")}>{p.v}</code>;
        if (p.t === "mention") {
          const self = p.v.slice(1).toLowerCase() === me.toLowerCase();
          return <span key={i} className={cn("rounded px-0.5 font-semibold", mine ? "bg-black/15" : self ? "mv-accent" : "bg-white/10 text-foreground")}>{p.v}</span>;
        }
        return <span key={i}>{p.v}</span>;
      })}
    </>
  );
}

export function ChatClient({ me, canManage, channels, activeId, initial, initialUnread, initialLast, initialReadUpTo, showList, usernames, team }: {
  me: string; canManage: boolean; channels: Channel[]; activeId: string; initial: ChatMsg[]; initialUnread: Record<string, number>;
  initialLast: Record<string, ChatLast>; initialReadUpTo: string | null; showList: boolean; usernames: string[]; team: TeamUser[];
}) {
  const router = useRouter();
  const { run, pending } = useAction();
  const [messages, setMessages] = useState<ChatMsg[]>(initial);
  const [unread, setUnread] = useState(initialUnread);
  const [last, setLast] = useState(initialLast);
  const [readTo, setReadTo] = useState(initialReadUpTo);
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [sending, setSending] = useState(false);
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const [hasMore, setHasMore] = useState(initial.length >= 80);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [dialog, setDialog] = useState<null | "new" | "edit">(null);
  const since = useRef(new Date().toISOString());
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true);
  const active = channels.find((c) => c.id === activeId)!;
  const myUsername = useMemo(() => messages.find((m) => m.author?.id === me)?.author?.username ?? "", [messages, me]);

  const merge = useCallback((incoming: ChatMsg[]) => {
    if (!incoming.length) return;
    setMessages((prev) => {
      const map = new Map(prev.map((m) => [m.id, m]));
      for (const m of incoming) map.set(m.id, m);
      return [...map.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    });
  }, []);

  // Neue Nachrichten abholen (nur wenn der Tab sichtbar ist, sonst seltener)
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      const visible = document.visibilityState === "visible";
      try {
        const r = await fetch(`/api/chat?channel=${activeId}&since=${encodeURIComponent(since.current)}${visible && !showList ? "&read=1" : ""}`, { cache: "no-store" });
        if (r.ok) {
          const j = (await r.json()) as { messages: ChatMsg[]; unread: Record<string, number>; last: Record<string, ChatLast>; readUpTo: string | null; now: string };
          since.current = j.now;
          merge(j.messages);
          setUnread(j.unread);
          setLast(j.last);
          setReadTo(j.readUpTo);
        }
      } catch { /* offline – nächster Versuch */ }
      if (!stop) timer = setTimeout(tick, visible ? POLL_MS : POLL_MS * 5);
    };
    void tick();
    const onVis = () => { clearTimeout(timer); void tick(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { stop = true; clearTimeout(timer); document.removeEventListener("visibilitychange", onVis); };
  }, [activeId, merge, showList]);

  // unten bleiben, wenn man unten war
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  // Eingabefeld wächst mit (max. ~6 Zeilen)
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [draft]);

  async function loadOlder() {
    const first = messages[0];
    if (!first || loadingOlder) return;
    setLoadingOlder(true);
    const el = scroller.current;
    const h = el?.scrollHeight ?? 0;
    const r = await fetch(`/api/chat?channel=${activeId}&before=${encodeURIComponent(first.createdAt)}`, { cache: "no-store" });
    if (r.ok) {
      const j = (await r.json()) as { messages: ChatMsg[] };
      setHasMore(j.messages.length >= 80);
      stick.current = false;
      merge(j.messages);
      requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - h; });
    }
    setLoadingOlder(false);
  }

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    const res = await sendChat({ channelId: activeId, body });
    setSending(false);
    if (!res.ok) return toast.error(res.error);
    setDraft("");
    stick.current = true;
    if (res.data) {
      const m = res.data as ChatMsg;
      merge([m]);
      setLast((l) => ({ ...l, [activeId]: { body: m.body.slice(0, 140), author: m.author?.name ?? null, mine: true, createdAt: m.createdAt, deleted: false } }));
    }
    input.current?.focus();
  }

  async function saveEdit() {
    if (!editing) return;
    const res = await editChat({ id: editing.id, body: editing.body });
    if (!res.ok) return toast.error(res.error);
    setMessages((prev) => prev.map((m) => (m.id === editing.id ? { ...m, body: editing.body.trim(), editedAt: new Date().toISOString() } : m)));
    setEditing(null);
  }

  function addEmoji(e: string) {
    const el = input.current;
    const r = insertAt(draft, e, el?.selectionStart ?? draft.length, el?.selectionEnd ?? draft.length, CHAT_MAX);
    setDraft(r.text);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(r.cursor, r.cursor); });
  }

  // @-Vorschläge für das aktuelle Wort
  const mentionQuery = /(?:^|\s)@([\w.-]*)$/.exec(draft)?.[1];
  const suggestions = mentionQuery !== undefined ? usernames.filter((u) => u.toLowerCase().startsWith(mentionQuery.toLowerCase())).slice(0, 6) : [];

  // Chatliste: neueste Unterhaltung oben (wie bei WhatsApp)
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return channels
      .filter((c) => !q || c.name.toLowerCase().includes(q) || (last[c.id]?.body ?? "").toLowerCase().includes(q))
      .sort((a, b) => (last[b.id]?.createdAt ?? "").localeCompare(last[a.id]?.createdAt ?? ""));
  }, [channels, last, query]);

  const subtitle = active.private
    ? t("Privat · {0} {1}", active.memberCount, active.memberCount === 1 ? t("Mitglied") : t("Mitglieder"))
    : active.description || t("Ganzes Team");

  return (
    <div className="nx-card grid h-[calc(100dvh-7.5rem)] min-h-[480px] grid-cols-[minmax(0,1fr)] overflow-hidden p-0 lg:grid-cols-[360px_minmax(0,1fr)]">
      {/* ───────── Chatliste ───────── */}
      <aside className={cn("min-h-0 min-w-0 flex-col border-white/[0.07] lg:flex lg:border-r", showList ? "flex" : "hidden")}>
        <div className="flex items-center justify-between px-4 pt-4 pb-3">
          <h1 className="text-xl font-semibold tracking-[-0.02em]">Chats</h1>
          {canManage && (
            <Button size="icon-sm" variant="ghost" aria-label={t("Neuen Chat anlegen")} title={t("Neuen Chat anlegen")} onClick={() => setDialog("new")}><MessageSquarePlus /></Button>
          )}
        </div>
        <div className="px-3 pb-2">
          <label className="flex items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.04] px-3.5 py-2 text-sm focus-within:border-white/20">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Chats durchsuchen")} aria-label={t("Chats durchsuchen")} className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground" />
          </label>
        </div>
        <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-2 nx-scroll" aria-label="Chats">
          {list.length === 0 && <p className="px-3 py-8 text-center text-sm text-muted-foreground">{t("Kein Chat gefunden.")}</p>}
          {list.map((c) => {
            const isActive = c.id === activeId && !showList;
            const n = c.id === activeId && !showList ? 0 : unread[c.id] ?? 0;
            const l = last[c.id];
            const preview = !l ? (c.description || t("Noch keine Nachrichten")) : l.deleted ? t("Nachricht gelöscht") : `${l.mine ? t("Du") : (l.author?.split(" ")[0] ?? t("Jemand"))}: ${l.body}`;
            return (
              <Link key={c.id} href={`/chat?c=${c.id}`} aria-current={isActive ? "page" : undefined}
                className={cn("flex items-center gap-3 rounded-2xl px-2.5 py-2.5 transition-colors", isActive ? "bg-white/[0.08]" : "hover:bg-white/[0.04]")}>
                <ChannelAvatar c={c} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={cn("truncate text-[15px]", n > 0 ? "font-semibold" : "font-medium")}>{c.name}</span>
                    {l && <span className={cn("shrink-0 text-[11px]", n > 0 ? "mv-accent-text font-semibold" : "text-muted-foreground")}>{listTime(l.createdAt)}</span>}
                  </span>
                  <span className="mt-0.5 flex items-center justify-between gap-2">
                    <span className={cn("flex min-w-0 items-center gap-1 truncate text-[13px]", n > 0 ? "text-foreground/85" : "text-muted-foreground", l?.deleted && "italic")}>
                      {l?.mine && !l.deleted && <CheckCheck className="size-3.5 shrink-0 opacity-70" />}
                      <span className="truncate">{preview}</span>
                    </span>
                    {n > 0 && <span className="mv-accent grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1.5 text-[11px] font-bold">{n > 99 ? "99+" : n}</span>}
                  </span>
                </span>
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* ───────── Unterhaltung ───────── */}
      <section className={cn("min-h-0 min-w-0 flex-col lg:flex", showList ? "hidden" : "flex")}>
        <header className="flex items-center gap-3 border-b border-white/[0.07] bg-white/[0.02] px-3 py-2.5 sm:px-4">
          <Link href="/chat?view=list" className="-ml-1 rounded-full p-1.5 text-muted-foreground hover:bg-white/5 hover:text-foreground lg:hidden" aria-label={t("Zurück zur Chatliste")}><ArrowLeft className="size-5" /></Link>
          <ChannelAvatar c={active} size="sm" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-semibold">{active.name}</h2>
            <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">{active.private ? <Lock className="size-3" /> : <Users className="size-3" />}{subtitle}</p>
          </div>
          {canManage && (
            <div className="flex gap-1">
              <Button size="icon-sm" variant="ghost" aria-label={t("Chat bearbeiten")} title={t("Chat bearbeiten")} onClick={() => setDialog("edit")}><Pencil /></Button>
              {(active.private || channels.filter((c) => !c.private).length > 1) && (
                <ConfirmButton size="icon-sm" variant="ghost" title={t("„{0}“ entfernen?", active.name)} description={t("Der Chat verschwindet für alle. Nachrichten bleiben in der Datenbank erhalten.")}
                  onConfirm={() => run(() => archiveChannel({ id: active.id }), { onSuccess: () => router.push("/chat") })}><Archive /></ConfirmButton>
              )}
            </div>
          )}
        </header>

        <div
          ref={scroller}
          className="min-h-0 flex-1 overflow-y-auto bg-[radial-gradient(rgba(255,255,255,0.045)_1px,transparent_1px)] [background-size:22px_22px] px-3 py-3 sm:px-6 nx-scroll"
          onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
        >
          {hasMore && (
            <div className="mb-3 text-center">
              <Button size="sm" variant="secondary" className="rounded-full" onClick={loadOlder} disabled={loadingOlder}>{loadingOlder && <Loader2 className="animate-spin" />} {t("Ältere Nachrichten laden")}</Button>
            </div>
          )}
          {messages.length === 0 && (
            <div className="mx-auto mt-16 max-w-xs rounded-2xl border border-white/[0.07] bg-[#141416]/90 px-4 py-3 text-center text-sm text-muted-foreground">
              {t("Noch keine Nachrichten in „")}{active.name}{t("“. Schreib die erste!")}
            </div>
          )}
          {messages.map((m, i) => {
            const prev = messages[i - 1];
            const next = messages[i + 1];
            const newDay = !prev || fmtDay(prev.createdAt) !== fmtDay(m.createdAt);
            const sameAsPrev = !newDay && prev && prev.author?.id === m.author?.id && Date.parse(m.createdAt) - Date.parse(prev.createdAt) < 5 * 60_000;
            const sameAsNext = next && fmtDay(next.createdAt) === fmtDay(m.createdAt) && next.author?.id === m.author?.id && Date.parse(next.createdAt) - Date.parse(m.createdAt) < 5 * 60_000;
            const mine = m.author?.id === me;
            const first = !sameAsPrev;
            const read = mine && !!readTo && m.createdAt <= readTo;
            return (
              <div key={m.id}>
                {newDay && (
                  <div className="sticky top-0 z-10 my-3 flex justify-center">
                    <span className="rounded-lg border border-white/[0.07] bg-[#141416]/95 px-3 py-1 text-[11px] font-medium text-muted-foreground shadow backdrop-blur">{fmtDay(m.createdAt)}</span>
                  </div>
                )}
                <div className={cn("group flex items-end gap-2", mine ? "justify-end" : "justify-start", first ? "mt-2.5" : "mt-0.5")}>
                  {!mine && (
                    <div className="w-8 shrink-0">
                      {!sameAsNext && <UserAvatar userId={m.author?.id} name={m.author?.name ?? "?"} hasAvatar={m.author?.hasAvatar} />}
                    </div>
                  )}
                  {/* Aktionen (neben der Blase) */}
                  {mine && !m.deleted && editing?.id !== m.id && (
                    <MsgActions mine canEdit onEdit={() => setEditing({ id: m.id, body: m.body })} onDelete={() => run(() => deleteChat({ id: m.id }), { refresh: false, onSuccess: () => setMessages((p) => p.map((x) => (x.id === m.id ? { ...x, deleted: true, body: "" } : x))) })} />
                  )}
                  <div
                    className={cn(
                      "relative max-w-[min(78%,40rem)] px-3 pt-1.5 pb-1 text-[14.5px] leading-snug shadow-sm",
                      mine ? "mv-accent rounded-2xl" : "rounded-2xl border border-white/[0.06] bg-[#1b1b1e] text-foreground",
                      first && (mine ? "rounded-tr-md" : "rounded-tl-md"),
                      editing?.id === m.id && "w-full max-w-[min(90%,40rem)]",
                    )}
                  >
                    {!mine && first && (
                      <div className="mb-0.5 flex items-baseline gap-1.5 text-[12.5px] font-semibold" style={{ color: m.author?.color && m.author.color !== "#000000" ? m.author.color : undefined }}>
                        <span className="truncate">{m.author?.name ?? t("Ehemaliges Mitglied")}</span>
                        {m.author && <span className="truncate text-[11px] font-normal text-muted-foreground">{m.author.role}</span>}
                      </div>
                    )}
                    {m.deleted ? (
                      <p className={cn("pr-14 italic", mine ? "opacity-70" : "text-muted-foreground")}>{t("🚫 Nachricht gelöscht")}</p>
                    ) : editing?.id === m.id ? (
                      <div className="space-y-1.5 py-1">
                        <Textarea autoFocus value={editing.body} maxLength={CHAT_MAX} rows={2} className="bg-black/20 text-foreground" onChange={(e) => setEditing({ id: m.id, body: e.target.value })}
                          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void saveEdit(); } if (e.key === "Escape") setEditing(null); }} />
                        <p className="text-[11px] opacity-70">{t("Enter speichern · Esc abbrechen")}</p>
                      </div>
                    ) : (
                      <p className="break-words whitespace-pre-wrap">
                        <Body text={m.body} me={myUsername} mine={mine} />
                        {/* Platzhalter, damit die Uhrzeit nicht den Text überdeckt */}
                        <span className="inline-block w-[4.6rem]" aria-hidden />
                      </p>
                    )}
                    <span className={cn("absolute right-2.5 bottom-1 flex items-center gap-1 text-[10.5px]", mine ? "opacity-75" : "text-muted-foreground")}>
                      {m.editedAt && !m.deleted && <span>{t("bearbeitet")}</span>}
                      {fmtTime(m.createdAt)}
                      {mine && !m.deleted && (read
                        ? <CheckCheck className="size-3.5 opacity-100" aria-label={t("Gelesen")} />
                        : <Check className="size-3.5" aria-label={t("Gesendet")} />)}
                    </span>
                  </div>
                  {!mine && !m.deleted && canManage && editing?.id !== m.id && (
                    <MsgActions onDelete={() => run(() => deleteChat({ id: m.id }), { refresh: false, onSuccess: () => setMessages((p) => p.map((x) => (x.id === m.id ? { ...x, deleted: true, body: "" } : x))) })} />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* ───────── Eingabe ───────── */}
        <div className="relative border-t border-white/[0.07] bg-white/[0.02] px-3 py-2.5 sm:px-4">
          {suggestions.length > 0 && (
            <div className="absolute bottom-full left-4 mb-2 flex flex-wrap gap-1 rounded-xl border bg-[#141416] p-1 shadow-lg">
              {suggestions.map((u) => (
                <button key={u} type="button" className="rounded-lg px-2 py-1 text-sm hover:bg-white/10" onClick={() => setDraft((d) => d.replace(/@([\w.-]*)$/, `@${u} `))}>@{u}</button>
              ))}
            </div>
          )}
          <div className="flex items-end gap-2">
            <div className="flex min-w-0 flex-1 items-end gap-1 rounded-3xl border border-white/[0.08] bg-white/[0.05] py-1 pr-2 pl-1.5 focus-within:border-white/20">
              <EmojiPicker onPick={addEmoji} compact />
              <textarea
                ref={input}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={CHAT_MAX}
                rows={1}
                placeholder={t("Nachricht")}
                aria-label={t("Nachricht an {0}", active.name)}
                className="max-h-40 min-h-9 flex-1 resize-none bg-transparent py-2 text-[14.5px] outline-none placeholder:text-muted-foreground"
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }}
              />
            </div>
            <button type="button" onClick={send} disabled={sending || !draft.trim()} aria-label={t("Senden")} title={t("Senden (Enter)")}
              className="mv-accent mv-accent-glow grid size-11 shrink-0 place-items-center rounded-full transition-opacity disabled:opacity-40 disabled:shadow-none">
              {sending ? <Loader2 className="size-5 animate-spin" /> : <SendHorizontal className="size-5" />}
            </button>
          </div>
          <p className="mt-1 hidden pl-2 text-[11px] text-muted-foreground sm:block">{t("Enter senden · Shift+Enter neue Zeile · @name erwähnt jemanden")}{canManage ? t(" · @team erwähnt alle") : ""}</p>
        </div>
      </section>

      {dialog && (
        <ChannelDialog
          key={dialog + active.id} open onOpenChange={(o) => !o && setDialog(null)} pending={pending} team={team} me={me}
          title={dialog === "new" ? t("Neuer Chat") : t("„{0}“ bearbeiten", active.name)}
          initial={dialog === "edit"
            ? { name: active.name, description: active.description ?? "", private: active.private, memberIds: active.memberIds }
            : { name: "", description: "", private: false, memberIds: [] }}
          onSubmit={(inputData) => {
            if (dialog === "new") run(() => createChannel(inputData), { onSuccess: (r) => { setDialog(null); if (r.ok && r.data) router.push(`/chat?c=${r.data}`); } });
            else run(() => updateChannel({ id: active.id, ...inputData }), { onSuccess: () => { setDialog(null); router.refresh(); } });
          }}
        />
      )}
    </div>
  );
}

/** Kleine Knöpfe neben einer Blase – erscheinen beim Überfahren */
function MsgActions({ mine, canEdit, onEdit, onDelete }: { mine?: boolean; canEdit?: boolean; onEdit?: () => void; onDelete: () => void }) {
  return (
    <div className={cn("mb-1 flex shrink-0 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100", mine ? "order-none" : "")}>
      {canEdit && onEdit && <Button size="icon-sm" variant="ghost" className="size-7 rounded-full" aria-label={t("Nachricht bearbeiten")} onClick={onEdit}><Pencil className="size-3.5" /></Button>}
      <ConfirmButton size="icon-sm" variant="ghost" className="size-7 rounded-full" title={t("Nachricht löschen?")} description={t("Die Nachricht wird für alle entfernt.")} onConfirm={onDelete}><Trash2 className="size-3.5" /></ConfirmButton>
    </div>
  );
}
