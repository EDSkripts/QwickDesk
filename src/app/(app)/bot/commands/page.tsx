import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { ModuleHeader } from "../ui";
import { CommandsEditor } from "./editor";

export const metadata: Metadata = { get title() { return t("Benutzerdefinierte Befehle"); } };

export default async function CommandsPage() {
  const [m, { roles, guild }, commands] = await Promise.all([loadModule("customCommands"), loadGuildCache(), db.customCommand.findMany({ orderBy: { name: "asc" } })]);
  return (
    <>
      <ModuleHeader moduleKey="customCommands" enabled={m.enabled} />
      <CommandsEditor
        roles={roles} serverName={guild?.name ?? t("Mein Server")}
        commands={commands.map((c) => ({ id: c.id, name: c.name, description: c.description, response: c.response, embed: c.embed, embedTitle: c.embedTitle, color: c.color, ephemeral: c.ephemeral, allowedRoleIds: c.allowedRoleIds, enabled: c.enabled, uses: c.uses }))}
      />
    </>
  );
}
