import type { Metadata } from "next";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { ModuleHeader } from "../ui";
import { CaptchaEditor } from "./editor";

export const metadata: Metadata = { title: "Captcha-Verifizierung" };

export default async function Page() {
  const [m, { channels, roles }] = await Promise.all([loadModule("captcha"), loadGuildCache()]);
  return (
    <>
      <ModuleHeader moduleKey="captcha" enabled={m.enabled} />
      <CaptchaEditor initial={m.config} channels={channels} roles={roles} />
    </>
  );
}
