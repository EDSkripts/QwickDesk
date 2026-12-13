import type { CapacitorConfig } from "@capacitor/cli";
import { existsSync, readFileSync } from "node:fs";

/**
 * Android- und iOS-App (Capacitor).
 *
 * Die App lädt das Dashboard direkt vom Server (HTTPS): gleiche Oberfläche, gleiche Daten, gleiche
 * Anmeldung und Rechte wie im Browser, Echtzeit-Updates über /api/live. Neue Dashboard-Funktionen
 * sind ohne App-Update sofort verfügbar. Ist der Server nicht erreichbar, zeigt die App die lokal
 * mitgelieferte Offline-Seite (www/offline.html), die automatisch neu verbindet.
 */
const shared = JSON.parse(readFileSync(new URL("../app.config.json", import.meta.url), "utf8")) as {
  appId: string; appName: string; appUrl: string; startPath: string;
};
const appUrl = new URL(process.env.NEXORA_APP_URL || shared.appUrl);
/** Push bei geschlossener App (Firebase Cloud Messaging) nur, wenn das Firebase-Projekt eingebunden ist */
const fcm = existsSync(new URL("./android/app/google-services.json", import.meta.url));

const config: CapacitorConfig = {
  appId: shared.appId,
  appName: shared.appName,
  webDir: "www",
  backgroundColor: "#000000",
  // „NexoraFCM“ sagt dem Dashboard, dass diese App-Version Push über Firebase empfangen kann
  appendUserAgent: `NexoraApp/1.0 (Mobile)${fcm ? " NexoraFCM" : ""}`,
  server: {
    url: new URL(shared.startPath || "/", appUrl).toString(),
    // nur HTTPS (Ausnahme: lokaler Test über NEXORA_APP_URL=http://…)
    cleartext: appUrl.protocol === "http:",
    androidScheme: "https",
    errorPath: "offline.html",
    // In der App bleiben: eigene Domain + Discord-Anmeldung (OAuth). Alles andere öffnet den Systembrowser.
    allowNavigation: [appUrl.hostname, "discord.com", "*.discord.com"],
  },
  android: {
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    LocalNotifications: { smallIcon: "ic_stat_notify", iconColor: "#FFFFFF" },
    PushNotifications: { presentationOptions: ["badge", "sound", "alert"] },
  },
  ios: {
    contentInset: "never",
    limitsNavigationsToAppBoundDomains: false,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
