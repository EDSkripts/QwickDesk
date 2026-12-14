import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/server/db";
import { MODULES, BOT_MODULE_KEYS as MODULE_KEYS } from "@/lib/bot/modules";
import { loadModuleStates } from "@/lib/server/bot-modules";
import { nowMs } from "@/lib/time";
import { fmtRelative } from "@/lib/format";
import { PageHeader, Panel, Pill } from "@/components/common/page";
import { ModuleCard } from "./overview-client";
import { MODULE_ROUTES } from "./nav";

export const metadata: Metadata = { title: "Bot-Einstellungen" };

export default async function BotOverviewPage() {
  const [states, bot, s] = await Promise.all([
    loadModuleStates(),
    db.botStatus.findUnique({ where: { id: "bot" } }),
    db.discordSettings.findUnique({ where: { id: "default" } }),
  ]);
  const online = !!bot?.lastHeartbeat && nowMs() - bot.lastHeartbeat.getTime() < 90_000;
  const active = MODULE_KEYS.filter((k) => states[k]).length;
  return (
    <>
      <PageHeader
        kicker="Discord"
        title="Bot-Einstellungen"
        description="Alle Funktionen des Discord-Bots an einem Ort. Änderungen übernimmt der Bot automatisch innerhalb weniger Sekunden."
        actions={
          <div className="flex items-center gap-2">
            <Pill tone={online ? "success" : "warning"} dot>{online ? "Bot online" : "Bot offline"}</Pill>
            <Pill>{active}/{MODULE_KEYS.length} Module aktiv</Pill>
          </div>
        }
      />
      {!online && (
        <Panel className="mb-5" title="Hinweis" description={bot?.lastHeartbeat ? `Letztes Lebenszeichen ${fmtRelative(bot.lastHeartbeat)}` : "Der Bot war noch nie verbunden."}>
          <p className="text-sm text-muted-foreground">
            Einstellungen werden gespeichert und greifen, sobald der Bot läuft. Token, Server-ID und Kanäle legst du unter{" "}
            <Link href="/bot/general" className="text-brand hover:underline">Verbindung & Kanäle</Link> fest.
          </p>
        </Panel>
      )}
      <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
        <ModuleCard href="/bot/tickets" icon="Ticket" label="Ticket-Panel" description="Panel mit Kategorien, Hinweisen, Auslastung und Banner." status={s?.panelMessageId ? "Veröffentlicht" : "Nicht veröffentlicht"} />
        {MODULE_KEYS.map((k) => (
          <ModuleCard key={k} moduleKey={k} href={MODULE_ROUTES[k]} icon={MODULES[k].icon} label={MODULES[k].label} description={MODULES[k].description} enabled={states[k]} />
        ))}
      </div>
    </>
  );
}
