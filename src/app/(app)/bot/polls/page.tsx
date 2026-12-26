import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { ModuleHeader } from "../ui";
import { PollsEditor } from "./editor";

export const metadata: Metadata = { get title() { return t("Umfragen"); } };

export default async function PollsPage() {
  const [m, { channels, roles }, polls] = await Promise.all([
    loadModule("polls"),
    loadGuildCache(),
    db.poll.findMany({ orderBy: { createdAt: "desc" }, take: 50, include: { votes: { select: { option: true, userId: true } } } }),
  ]);
  const now = new Date();
  return (
    <>
      <ModuleHeader moduleKey="polls" enabled={m.enabled} />
      <PollsEditor
        initial={m.config} channels={channels} roles={roles}
        polls={polls.map((p) => ({
          id: p.id, question: p.question, options: p.options, channelId: p.channelId, published: !!p.messageId, multiple: p.multiple,
          endsAt: p.endsAt?.toISOString() ?? null, closedAt: p.closedAt?.toISOString() ?? null, createdByTag: p.createdByTag, createdAt: p.createdAt.toISOString(),
          counts: p.options.map((_, i) => p.votes.filter((v) => v.option === i).length), voters: new Set(p.votes.map((v) => v.userId)).size,
          ended: !!p.closedAt || (!!p.endsAt && p.endsAt < now),
        }))}
      />
    </>
  );
}
