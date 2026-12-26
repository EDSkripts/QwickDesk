import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { ModuleHeader } from "../ui";
import { AutomationsEditor } from "./editor";

export const metadata: Metadata = { get title() { return t("Automatisierungen"); } };

export default async function Page() {
  const [m, { channels, roles }] = await Promise.all([loadModule("automations"), loadGuildCache()]);
  return (
    <>
      <ModuleHeader moduleKey="automations" enabled={m.enabled} />
      <AutomationsEditor initial={m.config} channels={channels} roles={roles} />
    </>
  );
}
