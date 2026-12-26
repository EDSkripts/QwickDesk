import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { embedDataSchema } from "@/lib/bot/embed-data";
import { ModuleHeader } from "../ui";
import { EmbedsEditor } from "./editor";

export const metadata: Metadata = { get title() { return t("Embed-Nachrichten"); } };

export default async function EmbedsPage() {
  const [m, { channels }, embeds, assets] = await Promise.all([
    loadModule("embeds"),
    loadGuildCache(),
    db.embedMessage.findMany({ orderBy: { updatedAt: "desc" } }),
    db.botAsset.findMany({ where: { kind: "image" }, orderBy: { createdAt: "desc" } }),
  ]);
  return (
    <>
      <ModuleHeader moduleKey="embeds" enabled={m.enabled} />
      <EmbedsEditor
        channels={channels}
        assets={assets.map((a) => ({ id: a.id, name: a.name, kind: a.kind, size: a.size }))}
        embeds={embeds.map((e) => ({ id: e.id, name: e.name, channelId: e.channelId, messageId: e.messageId, sentAt: e.sentAt?.toISOString() ?? null, data: embedDataSchema.parse(e.data ?? {}) }))}
      />
    </>
  );
}
