import type { Metadata } from "next";
import { requirePermission, hasPerm } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { PageHeader } from "@/components/common/page";
import { recentMessages, unreadByChannel } from "@/lib/server/chat";
import { sp, type PageArgs } from "@/lib/types";
import { ChatClient } from "./chat-client";

export const metadata: Metadata = { title: "Chat" };
export const dynamic = "force-dynamic";

export default async function ChatPage({ searchParams }: PageArgs) {
  const user = await requirePermission("messages.use");
  const params = await searchParams;
  let channels = await db.chatChannel.findMany({ where: { archived: false }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
  if (!channels.length) channels = [await db.chatChannel.create({ data: { name: "Allgemein", description: "Austausch im ganzen Team" } })];
  const active = channels.find((c) => c.id === sp(params, "c")) ?? channels[0];
  const [messages, unread, team] = await Promise.all([
    recentMessages(active.id),
    unreadByChannel(user.id),
    db.user.findMany({ where: { status: "ACTIVE" }, select: { username: true }, orderBy: { username: "asc" } }),
  ]);
  return (
    <>
      <PageHeader kicker="Organisation" title="Chat" description="Schneller Austausch im Team – mit @benutzername erwähnst du jemanden." />
      <ChatClient
        key={active.id}
        me={user.id}
        canManage={hasPerm(user, "team.manage")}
        channels={channels.map((c) => ({ id: c.id, name: c.name, description: c.description }))}
        activeId={active.id}
        initial={messages}
        initialUnread={unread}
        usernames={team.map((t) => t.username)}
      />
    </>
  );
}
