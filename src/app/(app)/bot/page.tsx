import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { db } from "@/lib/server/db";
import { MODULES, BOT_MODULE_KEYS as MODULE_KEYS } from "@/lib/bot/modules";
import { loadModuleStates } from "@/lib/server/bot-modules";
import { nowMs } from "@/lib/time";
import { fmtRelative } from "@/lib/format";
import { PageHeader, Panel, Pill } from "@/components/common/page";
import { ModuleCard } from "./overview-client";
import { MODULE_ROUTES } from "./nav";
import { requireUser } from "@/lib/auth/dal";
import { lockedModules } from "@/lib/server/features";

export const metadata: Metadata = { get title() { return t("Bot-Einstellungen"); } };

export default async function BotOverviewPage() {
  const user = await requireUser();
  const [states, bot, s, locked] = await Promise.all([
    loadModuleStates(),
    db.botStatus.findUnique({ where: { id: "bot" } }),
    db.discordSettings.findUnique({ where: { id: "default" } }),
    lockedModules(user.tenant?.guildId),
  ]);
  const isLocked = (k: string) => (locked as string[]).includes(k);
  const online = !!bot?.lastHeartbeat && nowMs() - bot.lastHeartbeat.getTime() < 90_000;
  const active = MODULE_KEYS.filter((k) => states[k] && !isLocked(k)).length;
  return (
    <>
      <PageHeader
        kicker="Discord"
        title={t("Bot-Einstellungen")}
        description={t("Alle Funktionen des Discord-Bots an einem Ort. Änderungen übernimmt der Bot automatisch innerhalb weniger Sekunden.")}
        actions={
          <div className="flex items-center gap-2">
            <Pill tone={online ? "success" : "warning"} dot>{online ? "Bot online" : "Bot offline"}</Pill>
            <Pill>{active}/{MODULE_KEYS.length} {t("Module aktiv")}</Pill>
          </div>
        }
      />
      {!online && (
        <Panel className="mb-5" title={t("Hinweis")} description={bot?.lastHeartbeat ? t("Letztes Lebenszeichen {0}", fmtRelative(bot.lastHeartbeat)) : t("Der Bot war noch nie verbunden.")}>
          <p className="text-sm text-muted-foreground">
            {t("Einstellungen werden gespeichert und greifen, sobald der Bot läuft. Token, Server-ID und Kanäle legst du unter")}{" "}
            <Link href="/bot/general" className="text-brand hover:underline">{t("Kanäle & Rollen")}</Link> {t("fest.")}
          </p>
        </Panel>
      )}
      <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
        <ModuleCard href="/bot/tickets" icon="Ticket" label={t("Ticket-Panel")} description={t("Panel mit Kategorien, Hinweisen, Auslastung und Banner.")} status={s?.panelMessageId ? t("Veröffentlicht") : t("Nicht veröffentlicht")} />
        {MODULE_KEYS.map((k) => (
          <ModuleCard key={k} moduleKey={k} href={MODULE_ROUTES[k]} icon={MODULES[k].icon} label={MODULES[k].label} description={MODULES[k].description} enabled={states[k] && !isLocked(k)} locked={isLocked(k)} />
        ))}
      </div>
    </>
  );
}
