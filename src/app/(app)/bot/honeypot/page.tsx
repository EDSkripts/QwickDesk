import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { ModuleHeader } from "../ui";
import { HoneypotEditor } from "./editor";

export const metadata: Metadata = { get title() { return t("Honeypot-Moderator"); } };

export default async function HoneypotPage() {
  const [m, { channels, roles }, recent] = await Promise.all([
    loadModule("honeypot"),
    loadGuildCache(),
    db.modCase.findMany({ where: { moderatorTag: "Honeypot" }, orderBy: { createdAt: "desc" }, take: 10 }),
  ]);
  return (
    <>
      <ModuleHeader moduleKey="honeypot" enabled={m.enabled} />
      <HoneypotEditor initial={m.config} channels={channels} roles={roles}
        recent={recent.map((c) => ({ id: c.id, number: c.number, type: c.type, targetTag: c.targetTag, createdAt: c.createdAt.toISOString() }))} />
    </>
  );
}
