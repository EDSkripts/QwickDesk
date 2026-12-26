import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { ModuleHeader } from "../ui";
import { RestrictedEditor } from "./editor";

export const metadata: Metadata = { get title() { return t("Eingeschränkte Kanäle"); } };

export default async function RestrictedChannelsPage() {
  const [m, { channels, roles }] = await Promise.all([loadModule("restrictedChannels"), loadGuildCache()]);
  return (
    <>
      <ModuleHeader moduleKey="restrictedChannels" enabled={m.enabled} />
      <RestrictedEditor initial={m.config} channels={channels} roles={roles} />
    </>
  );
}
