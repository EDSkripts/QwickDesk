import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/dal";
import { isPlatformAdmin } from "@/lib/server/features";
import { loadStoredSocialApps, socialApp, socialRedirectUri, SOCIAL_APP_KEYS } from "@/lib/server/social-apps";
import { PageHeader } from "@/components/common/page";
import { SocialAppsAdmin, type AppState } from "./social-client";

export const metadata: Metadata = { get title() { return t("Social-Media-Zugänge"); } };
export const dynamic = "force-dynamic";

export default async function SocialAppsPage() {
  const user = await requireUser();
  if (!(await isPlatformAdmin(user.id))) notFound();
  const stored = await loadStoredSocialApps(true);
  // Nur Kennung und Status an den Browser – Geheimnisse bleiben auf dem Server
  const apps: AppState[] = await Promise.all(SOCIAL_APP_KEYS.map(async (key) => {
    const active = await socialApp(key);
    return {
      key,
      id: stored[key]?.id ?? (active?.source === "env" ? active.id : ""),
      source: active?.source ?? null,
      updatedAt: stored[key]?.updatedAt ?? null,
      redirectUri: key === "twitch" ? null : socialRedirectUri(key),
    };
  }));
  return (
    <>
      <PageHeader
        kicker={t("QwickDesk-Team")}
        title={t("Social-Media-Zugänge")}
        description={t("Einmal hinterlegt, nutzen alle Server diese Zugänge. Server-Besitzer geben danach nur noch den Kanalnamen ein (Twitch) oder klicken auf „Verbinden“ (Instagram, TikTok).")}
      />
      <SocialAppsAdmin apps={apps} />
    </>
  );
}
