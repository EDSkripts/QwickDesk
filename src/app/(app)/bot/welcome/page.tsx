import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { ModuleHeader } from "../ui";
import { WelcomeEditor } from "./editor";

export const metadata: Metadata = { get title() { return t("Begrüßung & Abschied"); } };

export default async function WelcomePage() {
  const [m, { channels, roles, guild }, assets] = await Promise.all([
    loadModule("welcome"),
    loadGuildCache(),
    db.botAsset.findMany({ where: { kind: "image" }, orderBy: { createdAt: "desc" } }),
  ]);
  return (
    <>
      <ModuleHeader moduleKey="welcome" enabled={m.enabled} />
      <WelcomeEditor initial={m.config} channels={channels} roles={roles} serverName={guild?.name ?? t("Mein Server")} memberCount={guild?.memberCount ?? 0}
        assets={assets.map((a) => ({ id: a.id, name: a.name, kind: a.kind, size: a.size }))} />
    </>
  );
}
