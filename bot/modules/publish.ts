import { MODULES, type ModuleKey } from "@/lib/bot/modules";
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
  if (!(key in MODULES)) throw new Error(`Unbekanntes Modul: ${key}`);
  const k = key as ModuleKey;
  await reloadModuleState();
  await syncCommands();
  if (!enabled(k)) return `${DONE} – das Modul ist ausgeschaltet, deshalb wurde in Discord nichts gepostet`;
  switch (k) {
    case "captcha": return `${DONE} · Verifizierungs-Nachricht ${await captcha.publish()}`;
    case "reviews": return `${DONE} · Bewertungs-Panel ${await reviews.publishPanel(false)}`;
    case "statusPanel": return `${DONE} · Status-Panel ${await statusPanel.publish(true)}`;
    case "applications": return `${DONE} · Bewerbungs-Panel ${await applicationsPanel.publishPanel()}`;
    case "honeypot": return `${DONE} · ${await honeypot.ensureWarning(true)}`;
    case "suggestions": return `${DONE} · Anleitung im Vorschlagskanal ${await suggestions.publishGuide(true)}`;
    case "statsChannels": await stats.tick(true); return `${DONE} · Statistik-Kanäle aktualisiert`;
    case "music": return "Gespeichert – der Musik-Bot übernimmt Kanal und Playlist innerhalb von 15 Sekunden.";
    default: return `${DONE} – der Bot arbeitet ab sofort damit`;
  }
}
