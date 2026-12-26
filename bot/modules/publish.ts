import { MODULES, type ModuleKey } from "@/lib/bot/modules";
import { t } from "@/lib/i18n";
import { enabled, reloadModuleState } from "./state";
import { syncCommands } from "./custom-commands";
import * as captcha from "./captcha";
import * as reviews from "./reviews";
import * as applicationsPanel from "./applications-panel";
import * as statusPanel from "./status-panel";
import * as honeypot from "./honeypot";
import * as stats from "./stats";
import * as suggestions from "./suggestions";

const DONE = "Einstellungen übernommen";

/**
 * „Veröffentlichen“ aus dem Dashboard: Einstellungen sofort neu laden, Befehle abgleichen
 * und – falls das Modul eine feste Discord-Nachricht hat – diese posten bzw. aktualisieren.
 */
export async function publishModule(key: string): Promise<string> {
  if (!(key in MODULES)) throw new Error(t("Unbekanntes Modul: {0}", key));
  const k = key as ModuleKey;
  await reloadModuleState();
  await syncCommands();
  if (!enabled(k)) return t("{0} – das Modul ist ausgeschaltet, deshalb wurde in Discord nichts gepostet", t(DONE));
  switch (k) {
    case "captcha": return t("{0} · Verifizierungs-Nachricht {1}", t(DONE), await captcha.publish());
    case "reviews": return t("{0} · Bewertungs-Panel {1}", t(DONE), await reviews.publishPanel(false));
    case "statusPanel": return t("{0} · Status-Panel {1}", t(DONE), await statusPanel.publish(true));
    case "applications": return t("{0} · Bewerbungs-Panel {1}", t(DONE), await applicationsPanel.publishPanel());
    case "honeypot": return `${t(DONE)} · ${await honeypot.ensureWarning(true)}`;
    case "suggestions": return t("{0} · Anleitung im Vorschlagskanal {1}", t(DONE), await suggestions.publishGuide(true));
    case "statsChannels": await stats.tick(true); return t("{0} · Statistik-Kanäle aktualisiert", t(DONE));
    case "music": return t("Gespeichert – der Musik-Bot übernimmt Kanal und Playlist innerhalb von 15 Sekunden.");
    default: return t("{0} – der Bot arbeitet ab sofort damit", t(DONE));
  }
}
