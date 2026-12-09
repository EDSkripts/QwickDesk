import type { Metadata } from "next";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { ModuleHeader } from "../ui";
import { ModerationEditor } from "./editor";

export const metadata: Metadata = { title: "Moderation" };

export default async function Page() {
  const [m, { channels, roles }] = await Promise.all([loadModule("moderation"), loadGuildCache()]);
  return (
    <>
      <ModuleHeader moduleKey="moderation" enabled={m.enabled} />
      <ModerationEditor initial={m.config} channels={channels} roles={roles} />
    </>
  );
}
