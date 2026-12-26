import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { ModuleHeader } from "../ui";
import { TempChannelsEditor } from "./editor";

export const metadata: Metadata = { get title() { return t("Temporäre Kanäle"); } };

export default async function TempChannelsPage() {
  const [m, { channels }, active] = await Promise.all([loadModule("tempChannels"), loadGuildCache(), db.tempChannel.count()]);
  return (
    <>
      <ModuleHeader moduleKey="tempChannels" enabled={m.enabled} />
      <TempChannelsEditor initial={m.config} channels={channels} active={active} />
    </>
  );
}
