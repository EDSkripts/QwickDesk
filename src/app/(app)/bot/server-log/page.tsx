import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { ModuleHeader } from "../ui";
import { ServerLogEditor } from "./editor";

export const metadata: Metadata = { get title() { return t("Server-Log & Moderator-Kanal"); } };

export default async function ServerLogPage() {
  const [m, { channels }] = await Promise.all([loadModule("serverLog"), loadGuildCache()]);
  return (
    <>
      <ModuleHeader moduleKey="serverLog" enabled={m.enabled} />
      <ServerLogEditor initial={m.config} channels={channels} />
    </>
  );
}
