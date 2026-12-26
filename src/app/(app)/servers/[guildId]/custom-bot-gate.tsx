"use client";

import { Bot, ExternalLink, Lock } from "lucide-react";
import { t } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/common/page";
import Link from "next/link";

/** Hinweis für alle, solange „Eigener Bot“ noch in Arbeit ist. */
export function CustomBotWip({ invite }: { invite: string | null }) {
  return (
    <div className="space-y-4">
      {invite && (
        <Panel
          title={t("QwickDesk-Bot einladen")}
          description={t("Lade den Bot auf deinen Server, damit du ihn hier verwalten kannst.")}
        >
          <Button asChild>
            <a href={invite} target="_blank" rel="noreferrer">
              <ExternalLink /> {t("QwickDesk-Bot einladen")}
            </a>
          </Button>
        </Panel>
      )}
      <Panel>
        <div className="flex items-start gap-3 opacity-80">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border bg-secondary/60">
            <Bot className="size-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15px] font-medium">{t("Eigener Bot")}</h2>
              <span className="rounded-full border border-amber-400/40 px-2 py-0.5 text-[11px] text-amber-300">
                {t("In Arbeit")}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("Bald kannst du hier einen eigenen Bot mit eigenem Namen und Logo für deinen Server hinterlegen. Bis dahin läuft dein Server mit dem QwickDesk-Bot.")}
            </p>
          </div>
        </div>
      </Panel>
    </div>
  );
}

/** Nur für das QwickDesk-Team: Hinweis, ob der Server freigeschaltet ist, mit Link zur Team-Verwaltung. */
export function CustomBotTeamHint({ guildId, unlocked }: { guildId: string; unlocked: boolean }) {
  return (
    <div className="mb-4 flex items-center gap-3 rounded-xl border border-[#5b9cff]/30 bg-[#5b9cff]/[0.06] p-4 text-sm">
      <Lock className="size-4 shrink-0 text-[#8db8ff]" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{t("Team: „Eigener Bot“ ist für diesen Server")} {unlocked ? t("freigeschaltet") : t("noch gesperrt")}</p>
        <p className="text-xs text-muted-foreground">
          {unlocked ? t("Die Verwalter dieses Servers sehen und nutzen die Funktion.") : t("Du siehst die Funktion nur als Team-Mitglied. Die Verwalter sehen „In Arbeit“.")}
        </p>
      </div>
      <Button asChild size="sm" variant="outline"><Link href={`/platform/servers?q=${guildId}`}>{t("In der Team-Verwaltung ändern")}</Link></Button>
    </div>
  );
}
