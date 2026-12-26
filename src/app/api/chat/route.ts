import { NextResponse } from "next/server";
import { t } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth/dal";
import { can } from "@/lib/permissions";
import { db } from "@/lib/server/db";
import { changesSince, findVisibleChannel, lastByChannel, readUpTo, recentMessages, unreadByChannel } from "@/lib/server/chat";

export const dynamic = "force-dynamic";

/**
 * Team-Chat abfragen (Polling alle paar Sekunden):
 *  ?channel=…&since=ISO  → neue/geänderte Nachrichten + ungelesen pro Kanal
 *  ?channel=…&before=ISO → ältere Nachrichten nachladen
 * Mit &read=1 wird der Kanal als gelesen markiert (nur, wenn das Fenster sichtbar ist).
 */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: t("Nicht angemeldet") }, { status: 401 });
  if (!can(user.access, "messages.use")) return NextResponse.json({ error: t("Keine Berechtigung") }, { status: 403 });
  const url = new URL(req.url);
  const channelId = url.searchParams.get("channel") ?? "";
  const channel = channelId ? await findVisibleChannel(channelId, user.id) : null;
  if (!channel) return NextResponse.json({ error: t("Kanal nicht gefunden") }, { status: 404 });

  const now = new Date();
  const before = url.searchParams.get("before");
  if (before) return NextResponse.json({ messages: await recentMessages(channel.id, new Date(before)), now: now.toISOString() });

  const sinceRaw = url.searchParams.get("since");
  const since = sinceRaw && !Number.isNaN(Date.parse(sinceRaw)) ? new Date(sinceRaw) : null;
  const messages = since ? await changesSince(channel.id, new Date(since.getTime() - 1500)) : await recentMessages(channel.id);
  if (url.searchParams.get("read") === "1") {
    await db.chatRead.upsert({ where: { userId_channelId: { userId: user.id, channelId: channel.id } }, create: { userId: user.id, channelId: channel.id, lastReadAt: now }, update: { lastReadAt: now } });
  }
  const [unread, last, readTo] = await Promise.all([unreadByChannel(user.id), lastByChannel(user.id), readUpTo(channel.id, user.id)]);
  return NextResponse.json({ messages, unread, last, readUpTo: readTo, now: now.toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
