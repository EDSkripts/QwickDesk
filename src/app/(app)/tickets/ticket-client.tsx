"use client";

import { useRouter } from "next/navigation";
import { t as tt, intlLocale } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle, Archive, ArrowUpCircle, AtSign, Check, CheckCircle2, Pencil, ShieldMinus, CornerUpLeft, Download, FileText, Hand, Loader2, Lock, Paperclip, Plus, Reply, RotateCcw, Send, StickyNote, Trash2, UserMinus, UserPlus, X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConfirmButton, FormDialog, FormRow, NativeSelect } from "@/components/common/form";
import { formObject, useAction } from "@/components/common/use-action";
import { Field, Panel, Pill } from "@/components/common/page";
import { UserAvatar } from "@/components/common/user-avatar";
import { LABELS, fmtDateTime, fmtRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { fillTemplate, insertTemplate } from "@/lib/ticket-templates";
import { insertAt } from "@/lib/emojis";
import { EmojiPicker } from "@/components/common/emoji-picker";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import Link from "next/link";
import {
  addNote, assignTicketAction, claimTicket, createTicketAction, deleteNote, deleteTicket, discardDraftAttachment, manageParticipant, replyTicket,
  requestTranscript, setStatusAction, setTebexId, updateTicketMetaAction, renameTicketAction, escalateTicket, resetEscalation, removeTicketRole,
} from "./actions";

type Template = { id: string; name: string; content: string; forCategory: boolean };

type Status = "OPEN" | "IN_PROGRESS" | "WAITING" | "CLOSED" | "ARCHIVED";
type Priority = "LOW" | "NORMAL" | "HIGH" | "URGENT";
type Att = { id: string; filename: string; size: number; mimeType: string };

export type ThreadMessage = {
  id: string; content: string; source: "WEB" | "DISCORD" | "SYSTEM" | "API"; isStaff: boolean; authorName: string; createdAt: string;
  authorUserId: string | null; hasAvatar: boolean; avatarUrl: string | null; syncStatus: string; syncError: string | null; attachments: Att[];
  authorDiscordId: string | null;
  replyTo: { id: string; authorName: string; content: string; deleted: boolean } | null;
};

const isImage = (a: Att) => /^image\/(png|jpeg|gif|webp)$/.test(a.mimeType);
const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function CreateTicketButton({ categories }: { categories: { id: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const { run, pending } = useAction();
  const router = useRouter();
  return (
    <>
      <Button onClick={() => setOpen(true)}><Plus /> {tt("Ticket erstellen")}</Button>
      <FormDialog
        open={open} onOpenChange={setOpen} title={tt("Ticket erstellen")} pending={pending} submitLabel={tt("Erstellen")}
        description={tt("Interne Tickets oder Tickets im Namen eines Discord-Nutzers. Mit Discord-ID legt der Bot automatisch einen Ticketkanal an.")}
        onSubmit={(fd) =>
          run(() => createTicketAction(formObject(fd) as never), {
            onSuccess: (r) => { setOpen(false); const num = (r as { data?: { number: number } }).data?.number; if (num) router.push(`/tickets/${num}`); },
          })
        }
      >
        <FormRow label={tt("Kategorie")} htmlFor="categoryId">
          <NativeSelect id="categoryId" name="categoryId" required defaultValue="">
            <option value="" disabled>{tt("Kategorie wählen …")}</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </NativeSelect>
        </FormRow>
        <FormRow label={tt("Betreff")} htmlFor="subject"><Input id="subject" name="subject" required minLength={3} maxLength={200} /></FormRow>
        <FormRow label={tt("Beschreibung")} htmlFor="description"><Textarea id="description" name="description" rows={5} maxLength={4000} /></FormRow>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormRow label={tt("Priorität")} htmlFor="priority">
            <NativeSelect id="priority" name="priority" defaultValue="NORMAL">
              {Object.entries(LABELS.priority).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </NativeSelect>
          </FormRow>
          <FormRow label={tt("Discord-ID des Nutzers (optional)")} htmlFor="creatorDiscordId" hint={tt("Leer = deine verknüpfte Discord-ID")}>
            <Input id="creatorDiscordId" name="creatorDiscordId" inputMode="numeric" pattern="\d{17,20}" />
          </FormRow>
        </div>
      </FormDialog>
    </>
  );
}

export type TicketEvent = { id: string; title: string; startAt: string; endAt: string; allDay: boolean; personal: boolean; past: boolean; rsvp: string | null };

const RSVP_PILL: Record<string, { text: string; cls: string }> = {
  PENDING: { get text() { return tt("⏳ Antwort offen"); }, cls: "border-white/15 text-muted-foreground" },
  ACCEPTED: { get text() { return tt("✅ Angenommen"); }, cls: "border-success/40 bg-success/10 text-success" },
  DECLINED: { get text() { return tt("❌ Abgelehnt"); }, cls: "border-destructive/40 bg-destructive/10 text-destructive" },
  MAYBE: { get text() { return tt("🤔 Vielleicht"); }, cls: "border-warning/40 bg-warning/10 text-warning" },
};
export function RsvpPill({ rsvp }: { rsvp: string | null }) {
  const p = rsvp ? RSVP_PILL[rsvp] : null;
  if (!p) return null;
  return <span className={cn("inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px]", p.cls)} title={tt("Antwort des Ticket-Erstellers auf die Terminanfrage")}>{p.text}</span>;
}

export type TicketEscalation = {
  level: number; levels: { name: string }[];
  roles: { id: string; name: string; color: string | null; escalation: boolean }[];
};

export function TicketView({ ticket, messages, notes, history, drafts, categories, staff, selfId, perms, templates, selfName, canManageTemplates, events = null, canPlan = false, escalation = null }: {
  escalation?: TicketEscalation | null;
  events?: TicketEvent[] | null;
  canPlan?: boolean;
  ticket: {
    id: string; number: number; status: Status; priority: Priority; categoryId: string; categoryLabel: string; source: string; creatorName: string;
    creatorDiscordId: string | null; extraDiscordIds: string[]; discordChannelId: string | null; assignee: { id: string; name: string } | null;
    createdAt: string; closedAt: string | null; closedBy: string | null; closeReason: string | null; tebexId: string | null;
  };
  templates: Template[];
  selfName: string;
  canManageTemplates: boolean;
  messages: ThreadMessage[];
  notes: { id: string; content: string; createdAt: string; author: string; canDelete: boolean }[];
  history: { id: string; createdAt: string; assignee: string; by: string; source: string }[];
  drafts: Att[];
  categories: { id: string; label: string }[];
  staff: { id: string; name: string }[];
  selfId: string;
  perms: { reply: boolean; edit: boolean; close: boolean; del: boolean };
}) {
  const { run, pending } = useAction();
  const closed = ticket.status === "CLOSED" || ticket.status === "ARCHIVED";
  const [closeOpen, setCloseOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [replyTo, setReplyTo] = useState<ThreadMessage | null>(null);
  const canReply = perms.reply && !closed;

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-5">
        <div className="nx-card">
          <div className="space-y-1 p-4 sm:p-5">
            {messages.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">{tt("Noch keine Nachrichten.")}</p>}
            {messages.map((m) => <MessageRow key={m.id} m={m} onReply={canReply ? () => setReplyTo(m) : undefined} active={replyTo?.id === m.id} />)}
          </div>
          {canReply && <Composer ticketId={ticket.id} templates={templates} canManageTemplates={canManageTemplates}
            vars={{ user: ticket.creatorName, ticket: "#" + String(ticket.number).padStart(4, "0"), kategorie: ticket.categoryLabel.replace(/^\P{L}+/u, ""), bearbeiter: selfName, tebex: ticket.tebexId }}
            drafts={drafts} hasChannel={!!ticket.discordChannelId} replyTo={replyTo} onCancelReply={() => setReplyTo(null)} />}
          {closed && (
            <div className="flex items-center gap-2 border-t px-5 py-4 text-sm text-muted-foreground">
              <Lock className="size-4" /> {tt("Ticket ist")} {LABELS.ticketStatus[ticket.status].toLowerCase()}
              {ticket.closedBy && <> {tt("· von")} {ticket.closedBy}</>}{ticket.closeReason && <> · „{ticket.closeReason}“</>}
            </div>
          )}
        </div>
      </div>

      <div className="space-y-5">
        <Panel title={tt("Aktionen")}>
          <div className="grid gap-2">
            {perms.reply && !closed && ticket.assignee?.id !== selfId && (
              <Button variant="secondary" disabled={pending} onClick={() => run(() => claimTicket({ ticketId: ticket.id }))}><Hand /> {tt("Ticket übernehmen")}</Button>
            )}
            {perms.close && !closed && <Button variant="secondary" onClick={() => setCloseOpen(true)}><CheckCircle2 /> {tt("Schließen")}</Button>}
            {perms.close && closed && (
              <Button variant="secondary" disabled={pending} onClick={() => run(() => setStatusAction({ ticketId: ticket.id, status: "OPEN" }), { success: tt("Ticket wieder geöffnet.") })}><RotateCcw /> {tt("Wieder öffnen")}</Button>
            )}
            {perms.close && ticket.status === "CLOSED" && (
              <Button variant="ghost" disabled={pending} onClick={() => run(() => setStatusAction({ ticketId: ticket.id, status: "ARCHIVED" }), { success: tt("Ticket archiviert.") })}><Archive /> {tt("Archivieren")}</Button>
            )}
            <Button variant="ghost" asChild><a href={`/api/tickets/${ticket.id}/transcript`}><Download /> {tt("Transcript herunterladen")}</a></Button>
            {ticket.discordChannelId && (
              <Button variant="ghost" disabled={pending} onClick={() => run(() => requestTranscript({ ticketId: ticket.id }))}><FileText /> {tt("Transcript in Discord posten")}</Button>
            )}
            {perms.del && <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setDeleteOpen(true)}><Trash2 /> {tt("Endgültig löschen")}</Button>}
          </div>
        </Panel>

        <Panel title="Details">
          <div className="space-y-4 text-sm">
            <Field label="Status">
              {perms.reply && !closed ? (
                <NativeSelect value={ticket.status} disabled={pending} onChange={(e) => run(() => setStatusAction({ ticketId: ticket.id, status: e.target.value as Status }))}>
                  {(["OPEN", "IN_PROGRESS", "WAITING"] as const).map((s) => <option key={s} value={s}>{LABELS.ticketStatus[s]}</option>)}
                </NativeSelect>
              ) : <span>{LABELS.ticketStatus[ticket.status]}</span>}
            </Field>
            <Field label={tt("Priorität")}>
              {perms.edit ? (
                <NativeSelect value={ticket.priority} disabled={pending} onChange={(e) => run(() => updateTicketMetaAction({ ticketId: ticket.id, priority: e.target.value as Priority }))}>
                  {Object.entries(LABELS.priority).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </NativeSelect>
              ) : <span>{LABELS.priority[ticket.priority]}</span>}
            </Field>
            <Field label={tt("Kategorie")}>
              {perms.edit ? (
                <NativeSelect value={ticket.categoryId} disabled={pending} onChange={(e) => run(() => updateTicketMetaAction({ ticketId: ticket.id, categoryId: e.target.value }))}>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </NativeSelect>
              ) : <span>{ticket.categoryLabel}</span>}
            </Field>
            <Field label={tt("Bearbeiter")}>
              {perms.edit ? (
                <NativeSelect value={ticket.assignee?.id ?? ""} disabled={pending} onChange={(e) => run(() => assignTicketAction({ ticketId: ticket.id, assigneeId: e.target.value || undefined }))}>
                  <option value="">{tt("— nicht zugewiesen —")}</option>
                  {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </NativeSelect>
              ) : <span>{ticket.assignee?.name ?? "—"}</span>}
            </Field>
            <div className="grid grid-cols-2 gap-3 border-t pt-4 text-xs">
              <Field label={tt("Ersteller")}><span className="text-sm">{ticket.creatorName}</span></Field>
              <Field label={tt("Quelle")}><span className="text-sm">{LABELS.source[ticket.source as keyof typeof LABELS.source]}</span></Field>
              <Field label={tt("Erstellt")}><span className="text-sm">{fmtDateTime(ticket.createdAt)}</span></Field>
              <Field label={tt("Discord-Kanal")}>{ticket.discordChannelId ? <Pill tone="success" dot>{tt("verbunden")}</Pill> : <Pill>{tt("keiner")}</Pill>}</Field>
            </div>
            {ticket.creatorDiscordId && <p className="nx-num text-xs text-muted-foreground">{tt("Discord-ID:")} {ticket.creatorDiscordId}</p>}
            {ticket.creatorDiscordId && <TebexField ticketId={ticket.id} value={ticket.tebexId} canEdit={perms.reply} />}
          </div>
        </Panel>

        {events && <TicketEvents ticketId={ticket.id} events={events} canPlan={canPlan} />}

        {escalation && (perms.reply || perms.edit) && (escalation.levels.length > 0 || escalation.roles.length > 0) && (
          <EscalationPanel ticketId={ticket.id} esc={escalation} closed={closed} canRemove={perms.edit} />
        )}

        {perms.edit && <Participants ticketId={ticket.id} ids={ticket.extraDiscordIds} />}

        <Panel title={tt("Intern")}>
          <Tabs defaultValue="notes">
            <TabsList className="mb-3 w-full">
              <TabsTrigger value="notes">{tt("Notizen (")}{notes.length})</TabsTrigger>
              <TabsTrigger value="history">{tt("Zuweisungen")}</TabsTrigger>
            </TabsList>
            <TabsContent value="notes"><Notes ticketId={ticket.id} notes={notes} canAdd={perms.reply} /></TabsContent>
            <TabsContent value="history">
              {history.length === 0 ? <p className="text-sm text-muted-foreground">{tt("Noch keine Zuweisungen.")}</p> : (
                <ul className="space-y-2 text-sm">
                  {history.map((h) => (
                    <li key={h.id} className="flex justify-between gap-3">
                      <span><b className="font-medium">{h.assignee}</b> <span className="text-muted-foreground">{tt("durch")} {h.by}</span></span>
                      <span className="shrink-0 text-xs text-muted-foreground">{fmtRelative(h.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </TabsContent>
          </Tabs>
        </Panel>
      </div>

      <FormDialog
        open={closeOpen} onOpenChange={setCloseOpen} title={tt("Ticket schließen")} submitLabel={tt("Schließen")} pending={pending}
        description={ticket.discordChannelId ? tt("Der Discord-Kanal wird gesperrt und ein Transcript im Log-Kanal abgelegt.") : undefined}
        onSubmit={(fd) => run(() => setStatusAction({ ticketId: ticket.id, status: "CLOSED", reason: String(fd.get("reason") ?? "") || undefined }), { success: tt("Ticket geschlossen."), onSuccess: () => setCloseOpen(false) })}
      >
        <FormRow label={tt("Grund (optional, für den Nutzer sichtbar)")} htmlFor="reason"><Input id="reason" name="reason" maxLength={300} /></FormRow>
      </FormDialog>
      <FormDialog
        open={deleteOpen} onOpenChange={setDeleteOpen} title={tt("Ticket endgültig löschen")} submitLabel={tt("Löschen")} destructive pending={pending}
        description={tt("Löscht das Ticket mit allen Nachrichten, Notizen und Anhängen unwiderruflich. Ein vorhandener Discord-Kanal wird ebenfalls entfernt.")}
        onSubmit={(fd) => run(() => deleteTicket({ ticketId: ticket.id, confirm: String(fd.get("confirm") ?? "") as "LÖSCHEN" }))}
      >
        <FormRow label={tt("Zur Bestätigung LÖSCHEN eingeben")} htmlFor="confirm"><Input id="confirm" name="confirm" autoComplete="off" /></FormRow>
      </FormDialog>
    </div>
  );
}

/** Springt zur Originalnachricht und hebt sie kurz hervor. */
function jumpTo(id: string) {
  const el = document.getElementById(`msg-${id}`);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.classList.add("ring-1", "ring-brand/60");
  setTimeout(() => el.classList.remove("ring-1", "ring-brand/60"), 1400);
}

function MessageRow({ m, onReply, active }: { m: ThreadMessage; onReply?: () => void; active?: boolean }) {
  if (m.source === "SYSTEM") {
    return <div className="py-2 text-center text-xs text-muted-foreground">{m.content} · {fmtRelative(m.createdAt)}</div>;
  }
  return (
    <div id={`msg-${m.id}`} className={cn("group relative rounded-xl p-3 transition-shadow", m.isStaff && "bg-brand/[0.04]", active && "ring-1 ring-brand/50")}>
      {m.replyTo && (
        <button
          type="button" onClick={() => jumpTo(m.replyTo!.id)}
          className="mb-1.5 ml-[18px] flex max-w-full items-center gap-1.5 truncate pl-6 text-left text-xs text-muted-foreground hover:text-foreground"
        >
          <CornerUpLeft className="size-3 shrink-0 -scale-x-100 opacity-70" />
          <span className="shrink-0 font-medium text-foreground/80">@{m.replyTo.authorName}</span>
          <span className="truncate">{m.replyTo.deleted ? <i>{tt("Nachricht gelöscht")}</i> : m.replyTo.content}</span>
        </button>
      )}
      {onReply && (
        <button
          type="button" onClick={onReply} aria-label={tt("Auf Nachricht von {0} antworten", m.authorName)}
          className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs text-muted-foreground opacity-0 shadow-sm transition hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
        >
          <Reply className="size-3.5" /> {tt("Antworten")}
        </button>
      )}
      <div className="flex gap-3">
      {m.avatarUrl && !m.authorUserId ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={m.avatarUrl} alt="" className="size-8 shrink-0 rounded-full border border-white/10" referrerPolicy="no-referrer" />
      ) : (
        <UserAvatar userId={m.authorUserId} name={m.authorName} hasAvatar={m.hasAvatar} />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-sm font-medium">{m.authorName}</span>
          {m.isStaff && <Pill tone="brand">Team</Pill>}
          <span className="text-muted-foreground" title={fmtDateTime(m.createdAt)}>{fmtRelative(m.createdAt)} · {LABELS.source[m.source]}</span>
          {m.syncStatus === "PENDING" && <span className="inline-flex items-center gap-1 text-muted-foreground"><Loader2 className="size-3 animate-spin" /> {tt("wird an Discord gesendet")}</span>}
          {m.syncStatus === "FAILED" && <span className="inline-flex items-center gap-1 text-destructive" title={m.syncError ?? undefined}><AlertTriangle className="size-3" /> {tt("Discord-Sync fehlgeschlagen")}</span>}
        </div>
        {!(["(Anhang)", "(attachment)"].includes(m.content) && m.attachments.length > 0) && <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed">{m.content}</p>}
        {m.attachments.some(isImage) && (
          <div className="mt-2 flex flex-wrap gap-2">
            {m.attachments.filter(isImage).map((a) => (
              <a key={a.id} href={`/api/files/${a.id}`} target="_blank" rel="noreferrer" title={`${a.filename} · ${kb(a.size)}`} className="block overflow-hidden rounded-lg border bg-muted/30 transition hover:opacity-90">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/files/${a.id}`} alt={a.filename} loading="lazy" className="max-h-72 max-w-full object-contain sm:max-w-sm" />
              </a>
            ))}
          </div>
        )}
        {m.attachments.some((a) => !isImage(a)) && (
          <div className="mt-2 flex flex-wrap gap-2">
            {m.attachments.filter((a) => !isImage(a)).map((a) => (
              <a key={a.id} href={`/api/files/${a.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground">
                <Paperclip className="size-3" /> {a.filename} <span className="opacity-60">{kb(a.size)}</span>
              </a>
            ))}
          </div>
        )}
      </div>
      </div>
    </div>
  );
}

function Composer({ ticketId, drafts, hasChannel, replyTo, onCancelReply, templates, canManageTemplates, vars }: {
  ticketId: string; drafts: Att[]; hasChannel: boolean; replyTo: ThreadMessage | null; onCancelReply: () => void;
  templates: Template[]; canManageTemplates: boolean; vars: Parameters<typeof fillTemplate>[1];
}) {
  const [text, setText] = useState("");
  const [uploading, setUploading] = useState(false);
  const { run, pending } = useAction();
  const router = useRouter();
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (replyTo) input.current?.focus(); }, [replyTo]);
  const addEmoji = (emoji: string) => {
    const el = input.current;
    const r = insertAt(text, emoji, el?.selectionStart ?? text.length, el?.selectionEnd ?? text.length);
    setText(r.text);
    setTimeout(() => { el?.focus(); el?.setSelectionRange(r.cursor, r.cursor); }, 0);
  };

  const upload = async (file: File) => {
    setUploading(true);
    const fd = new FormData();
    fd.set("file", file);
    fd.set("target", "ticket");
    fd.set("targetId", ticketId);
    const res = await fetch("/api/uploads", { method: "POST", body: fd });
    setUploading(false);
    if (!res.ok) return toast.error((await res.json().catch(() => null))?.error ?? tt("Upload fehlgeschlagen"));
    router.refresh();
  };
  const send = () =>
    run(() => replyTicket({ ticketId, content: text, attachmentIds: drafts.slice(0, 5).map((d) => d.id), replyToId: replyTo?.id }), { onSuccess: () => { setText(""); onCancelReply(); } });
  const pings = !!(hasChannel && replyTo?.authorDiscordId);

  return (
    <div className="border-t p-4 sm:p-5">
      {replyTo && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs">
          <Reply className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">
            {tt("Antwort an")} <b className="font-medium">{replyTo.authorName}</b>
            <span className="text-muted-foreground"> · {replyTo.content.slice(0, 80)}</span>
          </span>
          {pings && <span className="inline-flex shrink-0 items-center gap-1 text-brand" title={tt("Der Autor wird im Discord-Ticketkanal erwähnt")}><AtSign className="size-3" /> {tt("wird in Discord gepingt")}</span>}
          <button type="button" aria-label={tt("Antwort abbrechen")} onClick={onCancelReply} className="shrink-0 text-muted-foreground hover:text-foreground"><X className="size-3.5" /></button>
        </div>
      )}
      <Textarea
        ref={input} value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={4000}
        placeholder={hasChannel ? tt("Antwort schreiben – wird im Discord-Ticketkanal gepostet …") : tt("Antwort schreiben …")}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && text.trim()) send(); if (e.key === "Escape" && replyTo) onCancelReply(); }}
      />
      {drafts.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {drafts.map((d) => (
            <span key={d.id} className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs">
              <Paperclip className="size-3" /> {d.filename}
              <button aria-label={tt("Anhang entfernen")} onClick={() => run(() => discardDraftAttachment({ id: d.id }))} className="text-muted-foreground hover:text-destructive"><X className="size-3" /></button>
            </span>
          ))}
        </div>
      )}
      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-4">
        <DropdownMenu>
          <DropdownMenuTrigger className="inline-flex items-center gap-1.5 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground">
            <FileText className="size-3.5" /> {tt("Vorlage")}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-80 w-72 overflow-y-auto">
            <DropdownMenuLabel>{tt("Antwortvorlage einfügen")}</DropdownMenuLabel>
            {templates.length === 0 && <p className="px-2 py-1.5 text-xs text-muted-foreground">{tt("Noch keine Vorlagen.")}</p>}
            {templates.map((t, i) => (
              <div key={t.id}>
                {i > 0 && t.forCategory !== templates[i - 1].forCategory && <DropdownMenuSeparator />}
                <DropdownMenuItem onSelect={() => { setText((cur) => insertTemplate(cur, fillTemplate(t.content, vars)).slice(0, 4000)); setTimeout(() => input.current?.focus(), 0); }} className="flex-col items-start gap-0.5">
                  <span className="text-sm">{t.name}</span>
                  <span className="line-clamp-1 text-xs text-muted-foreground">{t.content.replace(/\s+/g, " ")}</span>
                </DropdownMenuItem>
              </div>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild><Link href="/tickets/templates" className="text-xs">{canManageTemplates ? tt("Vorlagen verwalten …") : tt("Alle Vorlagen ansehen …")}</Link></DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <EmojiPicker onPick={addEmoji} />
        <label className={cn("inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground", uploading && "pointer-events-none opacity-60")}>
          {uploading ? <Loader2 className="size-3.5 animate-spin" /> : <Paperclip className="size-3.5" />} {tt("Anhang")}
          <input type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
        </label>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-[11px] text-muted-foreground sm:inline">{tt("Strg + Enter")}</span>
          <Button size="sm" disabled={pending || !text.trim()} onClick={send}>{pending ? <Loader2 className="animate-spin" /> : <Send />} {tt("Senden")}</Button>
        </div>
      </div>
    </div>
  );
}

function Notes({ ticketId, notes, canAdd }: { ticketId: string; notes: { id: string; content: string; createdAt: string; author: string; canDelete: boolean }[]; canAdd: boolean }) {
  const [text, setText] = useState("");
  const { run, pending } = useAction();
  return (
    <div className="space-y-3">
      {canAdd && (
        <div className="space-y-2">
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder={tt("Interne Notiz – nur für das Team sichtbar, nie in Discord")} maxLength={4000} />
          <Button size="sm" variant="secondary" disabled={pending || !text.trim()} onClick={() => run(() => addNote({ ticketId, content: text }), { onSuccess: () => setText("") })}>
            <StickyNote /> {tt("Notiz speichern")}
          </Button>
        </div>
      )}
      {notes.map((n) => (
        <div key={n.id} className="rounded-lg border border-warning/20 bg-warning/[0.04] p-3 text-sm">
          <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span><b className="font-medium text-foreground">{n.author}</b> · {fmtRelative(n.createdAt)}</span>
            {n.canDelete && (
              <ConfirmButton title={tt("Notiz löschen?")} variant="ghost" size="icon-sm" onConfirm={() => run(() => deleteNote({ id: n.id }))}><Trash2 /></ConfirmButton>
            )}
          </div>
          <p className="whitespace-pre-wrap break-words">{n.content}</p>
        </div>
      ))}
      {!notes.length && !canAdd && <p className="text-sm text-muted-foreground">{tt("Keine Notizen.")}</p>}
    </div>
  );
}

function Participants({ ticketId, ids }: { ticketId: string; ids: string[] }) {
  const [id, setId] = useState("");
  const { run, pending } = useAction();
  return (
    <Panel title={tt("Zusätzliche Teilnehmer")} description={tt("Discord-Nutzer mit Zugriff auf den Ticketkanal")}>
      <div className="space-y-2">
        {ids.map((d) => (
          <div key={d} className="flex items-center justify-between text-sm">
            <span className="nx-num">{d}</span>
            <Button size="icon-sm" variant="ghost" aria-label={tt("Entfernen")} disabled={pending} onClick={() => run(() => manageParticipant({ ticketId, discordId: d, mode: "remove" }))}><UserMinus /></Button>
          </div>
        ))}
        <div className="flex gap-2">
          <Input value={id} onChange={(e) => setId(e.target.value.replace(/\D/g, ""))} placeholder={tt("Discord-ID")} inputMode="numeric" className="h-8" />
          <Button size="sm" variant="secondary" disabled={pending || id.length < 17} onClick={() => run(() => manageParticipant({ ticketId, discordId: id, mode: "add" }), { onSuccess: () => setId("") })}><UserPlus /></Button>
        </div>
      </div>
    </Panel>
  );
}

function TebexField({ ticketId, value, canEdit }: { ticketId: string; value: string | null; canEdit: boolean }) {
  const [v, setV] = useState(value ?? "");
  const [editing, setEditing] = useState(false);
  const { run, pending } = useAction();
  if (!canEdit) return value ? <p className="nx-num text-xs text-muted-foreground">{tt("Tebex-ID:")} {value}</p> : null;
  if (!editing) {
    return (
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="min-w-0 truncate text-muted-foreground">{tt("Tebex-ID:")} {value ? <span className="nx-num select-all text-foreground">{value}</span> : <span>{tt("nicht hinterlegt")}</span>}</span>
        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => { setV(value ?? ""); setEditing(true); }}>{value ? tt("Ändern") : tt("Hinterlegen")}</Button>
      </div>
    );
  }
  const save = () => run(() => setTebexId({ ticketId, tebexId: v.trim() }), { onSuccess: () => setEditing(false) });
  return (
    <div className="space-y-1.5">
      <p className="text-xs text-muted-foreground">{tt("Tebex-ID (gilt für alle Tickets dieses Nutzers)")}</p>
      <div className="flex gap-2">
        <Input autoFocus value={v} onChange={(e) => setV(e.target.value)} placeholder="z. B. tbx-12a34b56c78-d9e0f1" maxLength={100} className="h-8"
          onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setEditing(false); }} />
        <Button size="sm" variant="secondary" disabled={pending} onClick={save}>{pending ? <Loader2 className="animate-spin" /> : tt("Speichern")}</Button>
      </div>
      <button type="button" className="text-[11px] text-muted-foreground hover:text-foreground" onClick={() => setEditing(false)}>{tt("Abbrechen")}</button>
    </div>
  );
}

/** Termine, die mit diesem Ticket verknüpft sind, plus „Termin planen“ */
function TicketEvents({ ticketId, events, canPlan }: { ticketId: string; events: TicketEvent[]; canPlan: boolean }) {
  return (
    <Panel
      title={tt("Termine")}
      actions={canPlan ? <Link href={`/calendar?view=week&newFor=${ticketId}`} className="mv-chip px-3 py-1 text-xs hover:bg-white/[0.1]">{tt("+ Termin planen")}</Link> : undefined}
      bodyClassName="px-3 pb-3 pt-3"
    >
      {events.length === 0 ? (
        <p className="px-2 pb-1 text-sm text-muted-foreground">{tt("Noch kein Termin mit diesem Ticket verknüpft.")}</p>
      ) : (
        <ul className="space-y-1">
          {events.map((e) => {
            const s = new Date(e.startAt);
            const past = e.past;
            return (
              <li key={e.id}>
                <Link href={`/calendar?view=week&date=${e.startAt.slice(0, 10)}&event=${e.id}`} className={cn("flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-white/[0.04]", past && "opacity-55")}>
                  <span className="mv-chip grid w-11 shrink-0 place-items-center py-1 text-center leading-tight">
                    <span className="text-[9.5px] uppercase text-muted-foreground">{s.toLocaleDateString(intlLocale(), { weekday: "short" })}</span>
                    <span className="mv-num text-[15px] font-semibold">{s.getDate()}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{e.title}</span>
                    <span className="block text-xs text-muted-foreground">
                      {e.allDay ? tt("ganztägig") : tt("{0} Uhr", s.toLocaleTimeString(intlLocale(), { hour: "2-digit", minute: "2-digit" }))}{e.personal ? tt(" · persönlich") : " · geteilt"}
                    </span>
                  </span>
                  <RsvpPill rsvp={e.rsvp} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/** Betreff mit Stift zum Umbenennen (für die Ticket-Kopfzeile) */
export function TicketTitle({ ticketId, subject, canEdit }: { ticketId: string; subject: string; canEdit: boolean }) {
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState(subject);
  const { run, pending } = useAction();
  if (!editing) {
    return (
      <span className="group inline-flex min-w-0 items-center gap-2">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{subject}</h1>
        {canEdit && (
          <button type="button" onClick={() => { setV(subject); setEditing(true); }} className="rounded-md p-1.5 text-muted-foreground hover:bg-white/5 hover:text-foreground" aria-label={tt("Ticket umbenennen")} title={tt("Ticket umbenennen")}>
            <Pencil className="size-4" />
          </button>
        )}
      </span>
    );
  }
  const save = () => run(() => renameTicketAction({ ticketId, subject: v }), { onSuccess: () => setEditing(false) });
  return (
    <form className="flex min-w-[min(100%,28rem)] flex-1 items-center gap-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <Input value={v} onChange={(e) => setV(e.target.value)} maxLength={200} autoFocus aria-label={tt("Neuer Betreff")} className="h-9 text-base"
        onKeyDown={(e) => { if (e.key === "Escape") setEditing(false); }} />
      <Button type="submit" size="sm" disabled={pending || v.trim().length < 3}>{pending ? <Loader2 className="animate-spin" /> : <Check />} {tt("Speichern")}</Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>{tt("Abbrechen")}</Button>
    </form>
  );
}

function EscalationPanel({ ticketId, esc, closed, canRemove }: { ticketId: string; esc: TicketEscalation; closed: boolean; canRemove: boolean }) {
  const { run, pending } = useAction();
  const [note, setNote] = useState("");
  const next = esc.levels.map((l, i) => ({ ...l, level: i + 1 })).filter((l) => l.level > esc.level);
  const current = esc.level > 0 ? esc.levels[esc.level - 1]?.name ?? tt("Stufe {0}", esc.level) : null;
  return (
    <Panel title={tt("Eskalation & Zugriff")} description={tt("An höhere Teammitglieder weitergeben – deren Rollen bekommen Zugriff auf den Ticketkanal.")}>
      <div className="space-y-3 text-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground">{tt("Aktuelle Stufe")}</span>
          {current ? <Pill tone="warning" dot>{tt("Stufe")} {esc.level} · {current}</Pill> : <Pill>{tt("nicht eskaliert")}</Pill>}
        </div>

        {!closed && next.length > 0 && (
          <div className="space-y-2 rounded-xl border bg-white/[0.02] p-2.5">
            <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder={tt("Grund (optional, erscheint im Ticket)")} className="h-8" />
            <div className="flex flex-wrap gap-1.5">
              {next.map((l) => (
                <Button key={l.level} size="sm" variant="secondary" disabled={pending} onClick={() => run(() => escalateTicket({ ticketId, level: l.level, note: note.trim() || undefined }), { onSuccess: () => setNote("") })}>
                  <ArrowUpCircle /> {l.name}
                </Button>
              ))}
            </div>
          </div>
        )}
        {!closed && esc.levels.length > 0 && next.length === 0 && <p className="text-xs text-muted-foreground">{tt("Höchste Stufe erreicht.")}</p>}

        {esc.roles.length > 0 && (
          <div className="space-y-1.5 border-t pt-3">
            <p className="text-xs text-muted-foreground">{tt("Rollen mit zusätzlichem Zugriff")}</p>
            {esc.roles.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-2">
                <span className="inline-flex min-w-0 items-center gap-2">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: r.color && r.color !== "#000000" ? r.color : "#99aab5" }} />
                  <span className="truncate">@{r.name}</span>
                </span>
                {canRemove && (
                  <ConfirmButton size="icon-sm" variant="ghost" title={tt("Zugriff für @{0} entfernen?", r.name)} description={tt("Die Rolle sieht den Ticketkanal danach nicht mehr (Support-Rollen mit Grundzugriff behalten ihn).")} confirmLabel={tt("Entfernen")} pending={pending}
                    onConfirm={() => run(() => removeTicketRole({ ticketId, roleId: r.id }))}>
                    <UserMinus />
                  </ConfirmButton>
                )}
              </div>
            ))}
          </div>
        )}

        {canRemove && esc.level > 0 && (
          <ConfirmButton variant="ghost" size="sm" className="w-full" title={tt("Eskalation zurücknehmen?")} description={tt("Das Ticket geht auf Stufe 0 zurück, die Rollen aller Eskalationsstufen verlieren den Zugriff auf den Kanal.")} confirmLabel={tt("Zurücknehmen")} pending={pending}
            onConfirm={() => run(() => resetEscalation({ ticketId }))}>
            <ShieldMinus /> {tt("Eskalation zurücknehmen")}
          </ConfirmButton>
        )}
      </div>
    </Panel>
  );
}
