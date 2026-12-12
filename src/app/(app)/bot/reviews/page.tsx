import type { Metadata } from "next";
import { db } from "@/lib/server/db";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { ModuleHeader } from "../ui";
import { ReviewsEditor } from "./editor";

export const metadata: Metadata = { title: "Bewertungen" };

export default async function ReviewsPage() {
  const [m, { channels, roles }, list, panel] = await Promise.all([
    loadModule("reviews"),
    loadGuildCache(),
    db.review.findMany({ orderBy: { updatedAt: "desc" }, take: 500 }),
    db.setting.findUnique({ where: { key: "botstate:reviews.panel" } }),
  ]);
  const panelState = panel?.value as { messageId?: string | null } | undefined;
  return (
    <>
      <ModuleHeader moduleKey="reviews" enabled={m.enabled} />
      <ReviewsEditor
        initial={m.config} channels={channels} roles={roles} enabled={m.enabled} panelPosted={!!panelState?.messageId}
        reviews={list.map((r) => ({
          id: r.id, number: r.number, userTag: r.userTag, avatarUrl: r.avatarUrl, rating: r.rating, comment: r.comment, hidden: r.hidden,
          staffReply: r.staffReply, published: !!r.messageId, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString(),
        }))}
      />
    </>
  );
}
