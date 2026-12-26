import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { ModuleHeader } from "../ui";
import { InvitesEditor } from "./editor";

export const metadata: Metadata = { get title() { return t("Einladungsnachverfolgung"); } };

export default async function InvitesPage() {
  const [m, { channels, roles }, grouped, recent] = await Promise.all([
    loadModule("invites"),
    loadGuildCache(),
    db.inviteJoin.groupBy({ by: ["inviterId", "inviterTag", "leftAt", "fake"], where: { inviterId: { not: null } }, _count: true }),
    db.inviteJoin.findMany({ orderBy: { joinedAt: "desc" }, take: 15 }),
  ]);
  const board = new Map<string, { tag: string; total: number; left: number; fake: number }>();
  for (const g of grouped) {
    const e = board.get(g.inviterId!) ?? { tag: g.inviterTag ?? g.inviterId!, total: 0, left: 0, fake: 0 };
    e.total += g._count;
    if (g.leftAt) e.left += g._count;
    if (g.fake) e.fake += g._count;
    board.set(g.inviterId!, e);
  }
  const leaderboard = [...board.entries()].map(([id, e]) => ({ id, ...e, net: e.total - e.left - e.fake })).sort((a, b) => b.net - a.net).slice(0, 15);
  return (
    <>
      <ModuleHeader moduleKey="invites" enabled={m.enabled} />
      <InvitesEditor initial={m.config} channels={channels} roles={roles} leaderboard={leaderboard}
        recent={recent.map((r) => ({ id: r.id, memberTag: r.memberTag, inviterTag: r.inviterTag, code: r.code, fake: r.fake, left: !!r.leftAt, joinedAt: r.joinedAt.toISOString() }))} />
    </>
  );
}
