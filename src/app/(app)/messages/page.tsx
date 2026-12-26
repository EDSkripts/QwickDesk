import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { Inbox, Mail, Send } from "lucide-react";
import { requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { EmptyState, PageHeader, Pill } from "@/components/common/page";
import { UserAvatar } from "@/components/common/user-avatar";
import { displayName, fmtDateTime, fmtRelative } from "@/lib/format";
import { sp, type PageArgs } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ComposeButton, MessageActions } from "./message-client";

export const metadata: Metadata = { get title() { return t("Nachrichten"); } };

export default async function MessagesPage({ searchParams }: PageArgs) {
  const user = await requirePermission("messages.use");
  const params = await searchParams;
  const box = sp(params, "box") === "sent" ? "sent" : "inbox";
  const openId = sp(params, "id");

  const [messages, users, unread] = await Promise.all([
    db.internalMessage.findMany({
      where: box === "inbox" ? { recipientId: user.id, deletedByRecipient: false } : { senderId: user.id, deletedBySender: false },
      include: { sender: true, recipient: true },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    db.user.findMany({ where: { status: "ACTIVE", id: { not: user.id } }, orderBy: { username: "asc" } }),
    db.internalMessage.count({ where: { recipientId: user.id, readAt: null, deletedByRecipient: false } }),
  ]);
  const open = messages.find((m) => m.id === openId) ?? null;
  const other = (m: (typeof messages)[number]) => (box === "inbox" ? m.sender : m.recipient);

  return (
    <>
      <PageHeader kicker={t("Kommunikation")} title={t("Nachrichten")} description={unread ? `${unread} ungelesen` : t("Interne Nachrichten im Team")} actions={<ComposeButton users={users.map((u) => ({ id: u.id, name: displayName(u) }))} />} />
      <div className="mb-4 flex gap-1.5">
        {[{ k: "inbox", l: t("Posteingang"), i: Inbox }, { k: "sent", l: t("Gesendet"), i: Send }].map(({ k, l, i: Icon }) => (
          <Link key={k} href={`/messages?box=${k}`} className={cn("inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm", box === k ? "border-white/20 bg-white/[0.07]" : "text-muted-foreground hover:text-foreground")}>
            <Icon className="size-4" /> {l} {k === "inbox" && unread > 0 && <Pill tone="brand">{unread}</Pill>}
          </Link>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <div className="nx-card overflow-hidden">
          {messages.length === 0 ? <EmptyState icon={Mail} title={box === "inbox" ? t("Posteingang leer") : t("Noch nichts gesendet")} /> : (
            <ul className="max-h-[70svh] divide-y overflow-y-auto">
              {messages.map((m) => {
                const o = other(m);
                const unreadMsg = box === "inbox" && !m.readAt;
                return (
                  <li key={m.id}>
                    <Link href={`/messages?box=${box}&id=${m.id}`} scroll={false} className={cn("flex gap-3 px-4 py-3 transition-colors hover:bg-white/[0.03]", open?.id === m.id && "bg-white/[0.05]")}>
                      <UserAvatar userId={o?.id} name={displayName(o)} hasAvatar={!!o?.avatarPath} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className={cn("truncate text-sm", unreadMsg ? "font-semibold" : "text-foreground/80")}>{o ? displayName(o) : t("Gelöschter Benutzer")}</span>
                          <span className="shrink-0 text-[11px] text-muted-foreground">{fmtRelative(m.createdAt)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {unreadMsg && <span className="size-1.5 shrink-0 rounded-full bg-brand" />}
                          {m.important && <Pill tone="warning">{t("wichtig")}</Pill>}
                          <span className={cn("truncate text-xs", unreadMsg ? "text-foreground" : "text-muted-foreground")}>{m.subject}</span>
                        </div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="nx-card min-h-[320px] p-5">
          {!open ? <EmptyState icon={Mail} title={t("Nachricht auswählen")} description={t("Wähle links eine Nachricht aus.")} /> : (
            <article>
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b pb-4">
                <div>
                  <h2 className="text-lg font-semibold">{open.subject}</h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {box === "inbox" ? t("Von {0}", displayName(open.sender)) : t("An {0}", displayName(open.recipient))} · {fmtDateTime(open.createdAt)}
                    {box === "sent" && <> · {open.readAt ? `gelesen ${fmtRelative(open.readAt)}` : "ungelesen"}</>}
                  </p>
                </div>
                <MessageActions
                  id={open.id} box={box} unread={box === "inbox" && !open.readAt}
                  reply={box === "inbox" && open.sender ? { id: open.sender.id, name: displayName(open.sender), subject: open.subject } : null}
                  users={users.map((u) => ({ id: u.id, name: displayName(u) }))}
                />
              </div>
              <div className="whitespace-pre-wrap break-words text-sm leading-relaxed">{open.body}</div>
            </article>
          )}
        </div>
      </div>
    </>
  );
}
