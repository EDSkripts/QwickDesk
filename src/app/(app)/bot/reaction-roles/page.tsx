import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { ModuleHeader } from "../ui";
import { ReactionRolesEditor } from "./editor";

export const metadata: Metadata = { get title() { return t("Reaktionsrollen"); } };

export default async function ReactionRolesPage() {
  const [m, { channels, roles }, panels] = await Promise.all([
    loadModule("reactionRoles"),
    loadGuildCache(),
    db.reactionRolePanel.findMany({ orderBy: { createdAt: "asc" } }),
  ]);
  return (
    <>
      <ModuleHeader moduleKey="reactionRoles" enabled={m.enabled} />
      <ReactionRolesEditor
        channels={channels} roles={roles}
        panels={panels.map((p) => ({
          id: p.id, name: p.name, channelId: p.channelId, messageId: p.messageId, mode: p.mode as "BUTTONS" | "SELECT" | "REACTIONS", exclusive: p.exclusive,
          title: p.title, description: p.description, color: p.color, entries: p.entries as { roleId: string; label: string; emoji: string; description: string }[],
        }))}
      />
    </>
  );
}
