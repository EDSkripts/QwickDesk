import type { Metadata } from "next";
import { t as tt } from "@/lib/i18n";
import { requirePermission, hasPerm } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { lastByChannel, readUpTo, recentMessages, unreadByChannel, visibleChannels } from "@/lib/server/chat";
import { displayName } from "@/lib/format";
import { sp, type PageArgs } from "@/lib/types";
import { ChatClient } from "./chat-client";

export const metadata: Metadata = { title: "Chat" };
export const dynamic = "force-dynamic";

export default async function ChatPage({ searchParams }: PageArgs) {
  const user = await requirePermission("messages.use");
  const params = await searchParams;
  const canManage = hasPerm(user, "team.manage");
  const load = () => db.chatChannel.findMany({
    where: visibleChannels(user.id), orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    include: { members: { select: { userId: true } } },
  });
  let channels = await load();
  // Es gibt immer mindestens einen Kanal für das ganze Team
  if (!(await db.chatChannel.count({ where: { archived: false, private: false } }))) {
    await db.chatChannel.create({ data: { name: tt("Allgemein"), description: tt("Austausch im ganzen Team") } });
    channels = await load();
  }
  const active = channels.find((c) => c.id === sp(params, "c")) ?? channels[0];
  const memberSet = new Set(active.members.map((m) => m.userId));
  const [messages, unread, last, readTo, team] = await Promise.all([
    recentMessages(active.id),
    unreadByChannel(user.id),
    lastByChannel(user.id),
    readUpTo(active.id, user.id),
    db.user.findMany({ where: { status: "ACTIVE" }, select: { id: true, username: true, firstName: true, lastName: true }, orderBy: { username: "asc" } }),
  ]);
  return (
    <>
      <ChatClient
        key={active.id}
        me={user.id}
        canManage={canManage}
        channels={channels.map((c) => ({
          id: c.id, name: c.name, description: c.description, private: c.private, memberCount: c.members.length,
          // Mitgliederliste nur für Verwalter (zum Bearbeiten)
          memberIds: canManage ? c.members.map((m) => m.userId) : [],
        }))}
        team={canManage ? team.map((t) => ({ id: t.id, name: displayName(t), username: t.username })) : []}
        activeId={active.id}
        initial={messages}
        initialUnread={unread}
        initialLast={last}
        initialReadUpTo={readTo}
        showList={!sp(params, "c") || sp(params, "view") === "list"}
        usernames={(active.private ? team.filter((t) => memberSet.has(t.id)) : team).map((t) => t.username)}
      />
    </>
  );
}
