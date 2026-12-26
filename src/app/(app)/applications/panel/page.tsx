import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { PageHeader } from "@/components/common/page";
import { PanelEditor } from "./editor";

export const metadata: Metadata = { get title() { return t("Bewerbungs-Panel"); } };

export default async function ApplicationPanelPage() {
  await requirePermission("applications.configure");
  const [m, { channels, roles }, settings, positions, questions, state] = await Promise.all([
    loadModule("applications"),
    loadGuildCache(),
    db.discordSettings.findUnique({ where: { id: "default" }, select: { applicationChannelId: true, applicationPingRoleIds: true } }),
    db.applicationPosition.findMany({ where: { active: true }, orderBy: [{ position: "asc" }, { name: "asc" }], select: { id: true, name: true, description: true } }),
    db.applicationQuestion.findMany({ where: { active: true }, select: { positionId: true } }),
    db.setting.findUnique({ where: { key: "botstate:applications.panel" } }),
  ]);
  const panel = state?.value as { messageId?: string | null } | undefined;
  return (
    <>
      <PageHeader
        kicker="Recruiting"
        title={t("Discord-Panel")}
        description={t("Ein Panel mit dem Knopf „Jetzt bewerben“ in deinem Discord. User wählen dort die Position und füllen das Formular direkt in Discord aus – eine eigene Webseite ist nicht nötig.")}
      />
      <PanelEditor
        initial={m.config}
        enabled={m.enabled}
        posted={!!panel?.messageId}
        inboxChannelId={settings?.applicationChannelId ?? null}
        pingRoleIds={settings?.applicationPingRoleIds ?? []}
        channels={channels}
        roles={roles}
        positions={positions.map((p) => ({ ...p, questions: questions.filter((q) => q.positionId === null || q.positionId === p.id).length }))}
      />
    </>
  );
}
