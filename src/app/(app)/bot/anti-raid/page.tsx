import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { ModuleHeader } from "../ui";
import { AntiRaidEditor } from "./editor";

export const metadata: Metadata = { get title() { return t("Anti-Raid & Spam-Schutz"); } };

export default async function Page() {
  const [m, { channels, roles }] = await Promise.all([loadModule("antiRaid"), loadGuildCache()]);
  return (
    <>
      <ModuleHeader moduleKey="antiRaid" enabled={m.enabled} />
      <AntiRaidEditor initial={m.config} channels={channels} roles={roles} />
    </>
  );
}
