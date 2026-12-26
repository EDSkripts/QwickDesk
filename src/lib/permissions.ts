/**
 * Zentraler Berechtigungskatalog. Wird beim Seed in die Tabelle Permission geschrieben
 * und ist die einzige Quelle der Wahrheit für serverseitige Prüfungen und die Navigation.
 */
import { t } from "@/lib/i18n";
export const PERMISSIONS = {
  "dashboard.view": { get label() { return t("Dashboard ansehen"); }, get group() { return t("Allgemein"); } },
  "messages.use": { get label() { return t("Interne Nachrichten nutzen"); }, get group() { return t("Allgemein"); } },

  "team.view": { get label() { return t("Teammitglieder ansehen"); }, group: "Team" },
  "team.manage": { get label() { return t("Teammitglieder verwalten"); }, group: "Team" },
  "team.internal": { get label() { return t("Interne Notizen & Infos sehen"); }, group: "Team" },
  "team.records": { get label() { return t("Beförderungen, Verwarnungen & Feedback dokumentieren"); }, group: "Team" },
  "departments.manage": { get label() { return t("Abteilungen verwalten"); }, group: "Team" },
  "roles.manage": { get label() { return t("Rollen & Rechte verwalten"); }, group: "Team" },
  "users.manage": { get label() { return t("Benutzerkonten & Sessions verwalten"); }, group: "Team" },

  "absences.request": { get label() { return t("Abwesenheiten beantragen"); }, get group() { return t("Abwesenheiten"); } },
  "absences.view": { get label() { return t("Abwesenheiten aller ansehen"); }, get group() { return t("Abwesenheiten"); } },
  "absences.manage": { get label() { return t("Abwesenheiten genehmigen"); }, get group() { return t("Abwesenheiten"); } },

  "calendar.view": { get label() { return t("Kalender ansehen"); }, get group() { return t("Organisation"); } },
  "calendar.create": { get label() { return t("Termine erstellen"); }, get group() { return t("Organisation"); } },
  "calendar.edit": { get label() { return t("Termine anderer bearbeiten"); }, get group() { return t("Organisation"); } },
  "tasks.view": { get label() { return t("Aufgaben ansehen"); }, get group() { return t("Organisation"); } },
  "tasks.create": { get label() { return t("Aufgaben erstellen"); }, get group() { return t("Organisation"); } },
  "tasks.manage": { get label() { return t("Alle Aufgaben bearbeiten & löschen"); }, get group() { return t("Organisation"); } },
  "announcements.view": { get label() { return t("Ankündigungen ansehen"); }, get group() { return t("Organisation"); } },
  "announcements.manage": { get label() { return t("Ankündigungen verwalten"); }, get group() { return t("Organisation"); } },
  "documents.view": { get label() { return t("Dokumente ansehen"); }, get group() { return t("Organisation"); } },
  "documents.manage": { get label() { return t("Dokumente verwalten"); }, get group() { return t("Organisation"); } },

  "tickets.view": { get label() { return t("Tickets ansehen"); }, group: "Support" },
  "tickets.reply": { get label() { return t("Auf Tickets antworten"); }, group: "Support" },
  "tickets.edit": { get label() { return t("Tickets bearbeiten (zuweisen, Priorität, Kategorie)"); }, group: "Support" },
  "tickets.close": { get label() { return t("Tickets schließen & wieder öffnen"); }, group: "Support" },
  "tickets.delete": { get label() { return t("Tickets löschen & archivieren"); }, group: "Support" },

  "applications.view": { get label() { return t("Bewerbungen ansehen"); }, get group() { return t("Bewerbungen"); } },
  "applications.edit": { get label() { return t("Bewerbungen bearbeiten"); }, get group() { return t("Bewerbungen"); } },
  "applications.decide": { get label() { return t("Bewerbungen annehmen/ablehnen"); }, get group() { return t("Bewerbungen"); } },
  "applications.configure": { get label() { return t("Bewerbungsformular konfigurieren"); }, get group() { return t("Bewerbungen"); } },

  "analytics.view": { get label() { return t("Statistiken ansehen"); }, group: "Analytics" },

  "discord.view": { get label() { return t("Discord-Status ansehen"); }, group: "Discord" },
  "discord.manage": { get label() { return t("Discord-Einstellungen verwalten"); }, group: "Discord" },
  "bot.configure": { get label() { return t("Bot-Einstellungen & Module verwalten"); }, group: "Discord" },
  "bot.moderate": { get label() { return t("Moderationsfälle ansehen & bearbeiten"); }, group: "Discord" },

  "platform.manage": { get label() { return t("QwickDesk-Team: alle Server sehen & Bereiche freischalten"); }, get group() { return t("Plattform"); } },

  "audit.view": { get label() { return t("Audit-Log ansehen"); }, group: "System" },
  "settings.manage": { get label() { return t("Einstellungen bearbeiten"); }, group: "System" },
} as const;

export type PermissionKey = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as PermissionKey[];

export function isPermissionKey(v: string): v is PermissionKey {
  return v in PERMISSIONS;
}

/** Owner besitzt implizit alle Rechte – unabhängig von der Tabelle. */
export const OWNER_POSITION = 1000;

export type AccessContext = {
  roleId: string;
  roleName: string;
  rolePosition: number;
  permissions: ReadonlySet<string>;
};

export function can(ctx: AccessContext | null | undefined, perm: PermissionKey): boolean {
  if (!ctx) return false;
  if (ctx.rolePosition >= OWNER_POSITION) return true;
  return ctx.permissions.has(perm);
}

export function canAny(ctx: AccessContext | null | undefined, perms: PermissionKey[]): boolean {
  return perms.some((p) => can(ctx, p));
}

/** Standardrollen für die Ersteinrichtung (anpassbar über „Rollen & Rechte“). */
export const DEFAULT_ROLES: {
  name: string;
  color: string;
  position: number;
  description: string;
  permissions: PermissionKey[] | "ALL";
}[] = [
  { name: "Owner", color: "#f59e0b", position: OWNER_POSITION, get description() { return t("Vollzugriff auf alle Bereiche"); }, permissions: "ALL" },
  { name: "Administrator", color: "#ef4444", position: 900, get description() { return t("Verwaltung von System, Team und Discord"); }, permissions: "ALL" },
  {
    name: "Management", color: "#8b5cf6", position: 800, get description() { return t("Teamführung und Entscheidungen"); },
    permissions: ["dashboard.view", "messages.use", "team.view", "team.manage", "team.internal", "team.records", "departments.manage",
      "absences.request", "absences.view", "absences.manage", "calendar.view", "calendar.create", "calendar.edit", "tasks.view",
      "tasks.create", "tasks.manage", "announcements.view", "announcements.manage", "documents.view", "documents.manage",
      "tickets.view", "tickets.reply", "tickets.edit", "tickets.close", "tickets.delete", "applications.view", "applications.edit",
      "applications.decide", "applications.configure", "analytics.view", "discord.view", "audit.view"],
  },
  {
    name: "Teamleitung", color: "#3b82f6", position: 700, get description() { return t("Leitung einzelner Abteilungen"); },
    permissions: ["dashboard.view", "messages.use", "team.view", "team.internal", "team.records", "absences.request", "absences.view",
      "absences.manage", "calendar.view", "calendar.create", "calendar.edit", "tasks.view", "tasks.create", "tasks.manage",
      "announcements.view", "announcements.manage", "documents.view", "documents.manage", "tickets.view", "tickets.reply",
      "tickets.edit", "tickets.close", "applications.view", "applications.edit", "applications.decide", "analytics.view", "discord.view"],
  },
  {
    name: "Moderator", color: "#10b981", position: 500, get description() { return t("Moderation und Support"); },
    permissions: ["dashboard.view", "messages.use", "team.view", "absences.request", "calendar.view", "calendar.create", "tasks.view",
      "tasks.create", "announcements.view", "documents.view", "tickets.view", "tickets.reply", "tickets.edit", "tickets.close",
      "applications.view", "applications.edit"],
  },
  {
    name: "Supporter", color: "#06b6d4", position: 400, get description() { return t("Bearbeitung von Support-Tickets"); },
    permissions: ["dashboard.view", "messages.use", "team.view", "absences.request", "calendar.view", "tasks.view", "tasks.create",
      "announcements.view", "documents.view", "tickets.view", "tickets.reply", "tickets.close"],
  },
  {
    name: "Designer", color: "#ec4899", position: 300, get description() { return t("Design & Medien"); },
    permissions: ["dashboard.view", "messages.use", "team.view", "absences.request", "calendar.view", "tasks.view", "tasks.create",
      "announcements.view", "documents.view"],
  },
  {
    name: "Developer", color: "#6366f1", position: 300, get description() { return t("Entwicklung"); },
    permissions: ["dashboard.view", "messages.use", "team.view", "absences.request", "calendar.view", "tasks.view", "tasks.create",
      "announcements.view", "documents.view", "discord.view"],
  },
  { name: "Bewerber", color: "#64748b", position: 10, get description() { return t("Bewerber ohne internen Zugriff"); }, permissions: [] },
];
