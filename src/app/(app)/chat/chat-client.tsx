"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Archive, Hash, Loader2, Lock, Pencil, Plus, SendHorizontal, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmButton } from "@/components/common/form";
import { ChannelDialog, type TeamUser } from "./channel-dialog";
import { useAction } from "@/components/common/use-action";
import { UserAvatar } from "@/components/common/user-avatar";
import { CHAT_MAX, chatParts } from "@/lib/chat";
import { fmtDay, fmtTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ChatMsg } from "@/lib/server/chat";
import { archiveChannel, createChannel, deleteChat, editChat, sendChat, updateChannel } from "./actions";

type Channel = { id: string; name: string; description: string | null; private: boolean; memberCount: number; memberIds: string[] };
const POLL_MS = 3000;

function Body({ text, me }: { text: string; me: string }) {
  return (
    <>
      {chatParts(text).map((p, i) => {
        if (p.t === "link") return <a key={i} href={p.v} target="_blank" rel="noopener noreferrer nofollow" className="text-sky-300 underline underline-offset-2 break-all">{p.v}</a>;
        if (p.t === "code") return <code key={i} className="rounded bg-white/10 px-1 py-px font-mono text-[0.9em]">{p.v}</code>;
        if (p.t === "mention") {
          const self = p.v.slice(1).toLowerCase() === me.toLowerCase();
          return <span key={i} className={cn("rounded px-0.5 font-medium", self ? "bg-amber-400/20 text-amber-200" : "bg-white/10 text-foreground")}>{p.v}</span>;
        }
        return <span key={i}>{p.v}</span>;
      })}
    </>
  );
}

export function ChatClient({ me, canManage, channels, activeId, initial, initialUnread, usernames, team }: {
  me: string; canManage: boolean; channels: Channel[]; activeId: string; initial: ChatMsg[]; initialUnread: Record<string, number>; usernames: string[]; team: TeamUser[];
}) {
  const router = useRouter();
  const { run, pending } = useAction();
  const [messages, setMessages] = useState<ChatMsg[]>(initial);
  const [unread, setUnread] = useState(initialUnread);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const [hasMore, setHasMore] = useState(initial.length >= 80);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [dialog, setDialog] = useState<null | "new" | "edit">(null);
  const since = useRef(new Date().toISOString());
  const scroller = useRef<HTMLDivElement>(null);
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
        const r = await fetch(`/api/chat?channel=${activeId}&since=${encodeURIComponent(since.current)}${visible ? "&read=1" : ""}`, { cache: "no-store" });
        if (r.ok) {
          const j = (await r.json()) as { messages: ChatMsg[]; unread: Record<string, number>; now: string };
          since.current = j.now;
          merge(j.messages);
          setUnread(j.unread);
        }
      } catch { /* offline – nächster Versuch */ }
      if (!stop) timer = setTimeout(tick, visible ? POLL_MS : POLL_MS * 5);
    };
    void tick();
    const onVis = () => { clearTimeout(timer); void tick(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { stop = true; clearTimeout(timer); document.removeEventListener("visibilitychange", onVis); };
  }, [activeId, merge]);

  // unten bleiben, wenn man unten war
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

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
    if (res.data) merge([res.data as ChatMsg]);
  }

  async function saveEdit() {
    if (!editing) return;
    const res = await editChat({ id: editing.id, body: editing.body });
    if (!res.ok) return toast.error(res.error);
    setMessages((prev) => prev.map((m) => (m.id === editing.id ? { ...m, body: editing.body.trim(), editedAt: new Date().toISOString() } : m)));
    setEditing(null);
  }

  // @-Vorschläge für das aktuelle Wort
  const mentionQuery = /(?:^|\s)@([\w.-]*)$/.exec(draft)?.[1];
  const suggestions = mentionQuery !== undefined ? usernames.filter((u) => u.toLowerCase().startsWith(mentionQuery.toLowerCase())).slice(0, 6) : [];

  return (
    <div className="grid h-[calc(100dvh-14rem)] min-h-[460px] gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="nx-card flex flex-col overflow-hidden p-2">
        <div className="flex items-center justify-between px-2 py-1.5">
          <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Kanäle</span>
          {canManage && <Button size="icon-sm" variant="ghost" aria-label="Kanal anlegen" onClick={() => setDialog("new")}><Plus /></Button>}
        </div>
        <nav className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-y-auto">
          {channels.map((c) => {
            const n = c.id === activeId ? 0 : unread[c.id] ?? 0;
            return (
              <Link key={c.id} href={`/chat?c=${c.id}`} className={cn("flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm", c.id === activeId ? "bg-white/[0.08] text-foreground" : "text-muted-foreground hover:bg-white/[0.04] hover:text-foreground", n > 0 && "font-semibold text-foreground")}>
                {c.private ? <Lock className="size-4 shrink-0 opacity-60" aria-label="Privat" /> : <Hash className="size-4 shrink-0 opacity-60" />} <span className="truncate">{c.name}</span>
                {n > 0 && <span className="ml-auto rounded-full bg-white px-1.5 text-[11px] font-semibold text-black">{n > 99 ? "99+" : n}</span>}
              </Link>
            );
          })}
        </nav>
      </aside>

      <section className="nx-card flex min-h-0 flex-col overflow-hidden">
        <header className="flex items-center gap-3 border-b px-4 py-3">
          {active.private ? <Lock className="size-5 text-muted-foreground" /> : <Hash className="size-5 text-muted-foreground" />}
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-medium">{active.name}</h2>
            {(active.private || active.description) && (
              <p className="truncate text-xs text-muted-foreground">
                {active.private && <>Privat · {active.memberCount} {active.memberCount === 1 ? "Mitglied" : "Mitglieder"}{active.description ? " · " : ""}</>}
                {active.description}
              </p>
            )}
          </div>
          {canManage && (
            <div className="flex gap-1">
              <Button size="icon-sm" variant="ghost" aria-label="Kanal bearbeiten" onClick={() => setDialog("edit")}><Pencil /></Button>
              {(active.private || channels.filter((c) => !c.private).length > 1) && (
                <ConfirmButton size="icon-sm" variant="ghost" aria-label="Kanal entfernen" title={`#${active.name} entfernen?`} description="Der Kanal verschwindet für alle. Nachrichten bleiben in der Datenbank erhalten."
                  onConfirm={() => run(() => archiveChannel({ id: active.id }), { onSuccess: () => router.push("/chat") })}><Archive /></ConfirmButton>
              )}
            </div>
          )}
        </header>

        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 py-3" onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}>
          {hasMore && (
            <div className="mb-3 text-center">
              <Button size="sm" variant="ghost" onClick={loadOlder} disabled={loadingOlder}>{loadingOlder && <Loader2 className="animate-spin" />} Ältere Nachrichten laden</Button>
            </div>
          )}
          {messages.length === 0 && <p className="py-16 text-center text-sm text-muted-foreground">Noch keine Nachrichten in #{active.name}. Schreib die erste!</p>}
          {messages.map((m, i) => {
            const prev = messages[i - 1];
            const newDay = !prev || fmtDay(prev.createdAt) !== fmtDay(m.createdAt);
            const grouped = !newDay && prev && prev.author?.id === m.author?.id && !prev.deleted && Date.parse(m.createdAt) - Date.parse(prev.createdAt) < 5 * 60_000;
            const mine = m.author?.id === me;
            return (
              <div key={m.id}>
                {newDay && <div className="my-3 flex items-center gap-3 text-[11px] text-muted-foreground"><span className="h-px flex-1 bg-white/10" />{fmtDay(m.createdAt)}<span className="h-px flex-1 bg-white/10" /></div>}
                <div className={cn("group relative -mx-2 flex gap-3 rounded-lg px-2 hover:bg-white/[0.025]", grouped ? "py-0.5" : "mt-2 py-1")}>
                  <div className="w-8 shrink-0">
                    {!grouped && <UserAvatar userId={m.author?.id} name={m.author?.name ?? "?"} hasAvatar={m.author?.hasAvatar} />}
                    {grouped && <span className="hidden pt-0.5 text-[10px] text-muted-foreground group-hover:block">{fmtTime(m.createdAt)}</span>}
                  </div>
                  <div className="min-w-0 flex-1">
                    {!grouped && (
                      <div className="flex items-baseline gap-2">
                        <span className="text-sm font-medium" style={{ color: m.author?.color }}>{m.author?.name ?? "Ehemaliges Mitglied"}</span>
                        {m.author && <span className="text-[11px] text-muted-foreground">@{m.author.username} · {m.author.role}</span>}
                        <span className="text-[11px] text-muted-foreground">{fmtTime(m.createdAt)}</span>
                      </div>
                    )}
                    {m.deleted ? (
                      <p className="text-sm text-muted-foreground italic">Nachricht gelöscht</p>
                    ) : editing?.id === m.id ? (
                      <div className="mt-1 space-y-2">
                        <Textarea autoFocus value={editing.body} maxLength={CHAT_MAX} rows={2} onChange={(e) => setEditing({ id: m.id, body: e.target.value })}
                          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void saveEdit(); } if (e.key === "Escape") setEditing(null); }} />
                        <p className="text-[11px] text-muted-foreground">Enter speichern · Esc abbrechen</p>
                      </div>
                    ) : (
                      <p className="text-sm break-words whitespace-pre-wrap text-foreground/90"><Body text={m.body} me={myUsername} />{m.editedAt && <span className="ml-1 text-[10px] text-muted-foreground">(bearbeitet)</span>}</p>
                    )}
                  </div>
                  {!m.deleted && (mine || canManage) && editing?.id !== m.id && (
                    <div className="absolute -top-3 right-2 hidden gap-0.5 rounded-lg border bg-background p-0.5 shadow group-hover:flex">
                      {mine && <Button size="icon-sm" variant="ghost" aria-label="Bearbeiten" onClick={() => setEditing({ id: m.id, body: m.body })}><Pencil /></Button>}
                      <ConfirmButton size="icon-sm" variant="ghost" aria-label="Löschen" title="Nachricht löschen?" description="Die Nachricht wird für alle entfernt."
                        onConfirm={() => run(() => deleteChat({ id: m.id }), { refresh: false, onSuccess: () => setMessages((p) => p.map((x) => (x.id === m.id ? { ...x, deleted: true, body: "" } : x))) })}><Trash2 /></ConfirmButton>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="relative border-t p-3">
          {suggestions.length > 0 && (
            <div className="absolute bottom-full left-3 mb-1 flex flex-wrap gap-1 rounded-lg border bg-background p-1 shadow-lg">
              {suggestions.map((u) => (
                <button key={u} type="button" className="rounded px-2 py-1 text-sm hover:bg-white/10" onClick={() => setDraft((d) => d.replace(/@([\w.-]*)$/, `@${u} `))}>@{u}</button>
              ))}
            </div>
          )}
          <div className="flex items-end gap-2">
            <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={CHAT_MAX} rows={1} placeholder={`Nachricht an #${active.name}`} aria-label="Nachricht"
              className="max-h-40 min-h-10 resize-none"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} />
            <Button onClick={send} disabled={sending || !draft.trim()} aria-label="Senden">{sending ? <Loader2 className="animate-spin" /> : <SendHorizontal />}</Button>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">Enter senden · Shift+Enter neue Zeile · @name erwähnt jemanden{canManage ? " · @team erwähnt alle" : ""}</p>
        </div>
      </section>

      {dialog && (
        <ChannelDialog
          key={dialog + active.id} open onOpenChange={(o) => !o && setDialog(null)} pending={pending} team={team} me={me}
          title={dialog === "new" ? "Neuer Kanal" : `#${active.name} bearbeiten`}
          initial={dialog === "edit"
            ? { name: active.name, description: active.description ?? "", private: active.private, memberIds: active.memberIds }
            : { name: "", description: "", private: false, memberIds: [] }}
          onSubmit={(input) => {
            if (dialog === "new") run(() => createChannel(input), { onSuccess: (r) => { setDialog(null); if (r.ok && r.data) router.push(`/chat?c=${r.data}`); } });
            else run(() => updateChannel({ id: active.id, ...input }), { onSuccess: () => { setDialog(null); router.refresh(); } });
          }}
        />
      )}
      {editing && <button type="button" className="sr-only" onClick={() => setEditing(null)}><X /> Bearbeiten abbrechen</button>}
    </div>
  );
}
