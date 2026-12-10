import { db } from "./db";

/** Report-Kategorien, die einzeln aktiviert/deaktiviert werden können. */
export const REPORT_CATEGORIES = {
  team: "Teammitglieder",
  roles: "Rollen & Berechtigungen",
  tickets: "Tickets",
  applications: "Bewerbungen",
  calendar: "Termine",
  tasks: "Aufgaben",
  absences: "Abwesenheiten",
  communication: "Ankündigungen & Dokumente",
  settings: "Einstellungen",
  bot: "Discord-Bot",
  errors: "Fehler",
  security: "Sicherheit",
  system: "System, Updates & Deployments",
} as const;
export type ReportCategory = keyof typeof REPORT_CATEGORIES;

export type GeneralSettings = {
  appName: string;
  organization: string;
  timezone: string;
  accentColor: string;
};

export type SecuritySettings = {
  sessionHours: number;
  rememberDays: number;
  maxFailedLogins: number;
  lockMinutes: number;
};

export type PrivacySettings = {
  /** Tage, nach denen abgeschlossene Bewerbungen anonymisiert werden */
  applicationRetentionDays: number;
  /** Tage, nach denen geschlossene Tickets gelöscht werden (0 = nie) */
  ticketRetentionDays: number;
  /** Tage, nach denen Audit-Logs gelöscht werden */
  auditRetentionDays: number;
  /** Tage, nach denen versendete Reports aus der Queue entfernt werden */
  webhookRetentionDays: number;
};

export type SettingsMap = {
  general: GeneralSettings;
  security: SecuritySettings;
  privacy: PrivacySettings;
  reports: Record<ReportCategory, boolean>;
};

export const DEFAULT_SETTINGS: SettingsMap = {
  general: { appName: "Maavim Modding Team", organization: "Maavim Modding", timezone: "Europe/Berlin", accentColor: "#3b82f6" },
  security: { sessionHours: 12, rememberDays: 30, maxFailedLogins: 5, lockMinutes: 15 },
  privacy: { applicationRetentionDays: 180, ticketRetentionDays: 365, auditRetentionDays: 730, webhookRetentionDays: 30 },
  reports: Object.fromEntries(Object.keys(REPORT_CATEGORIES).map((k) => [k, true])) as Record<ReportCategory, boolean>,
};

export async function getSetting<K extends keyof SettingsMap>(key: K): Promise<SettingsMap[K]> {
  const row = await db.setting.findUnique({ where: { key: key as string } });
  const def = DEFAULT_SETTINGS[key];
  if (!row) return def;
  return { ...def, ...(row.value as object) } as SettingsMap[K];
}

export async function setSetting<K extends keyof SettingsMap>(key: K, value: SettingsMap[K], userId?: string) {
  await db.setting.upsert({
    where: { key },
    create: { key, value: value as object, updatedById: userId },
    update: { value: value as object, updatedById: userId },
  });
}
