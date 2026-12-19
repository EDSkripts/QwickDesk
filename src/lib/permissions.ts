/**
 * Zentraler Berechtigungskatalog. Wird beim Seed in die Tabelle Permission geschrieben
 * und ist die einzige Quelle der Wahrheit für serverseitige Prüfungen und die Navigation.
 */
export const PERMISSIONS = {
  "dashboard.view": { label: "Dashboard ansehen", group: "Allgemein" },
  "messages.use": { label: "Interne Nachrichten nutzen", group: "Allgemein" },

  "team.view": { label: "Teammitglieder ansehen", group: "Team" },
  "team.manage": { label: "Teammitglieder verwalten", group: "Team" },
  "team.internal": { label: "Interne Notizen & Infos sehen", group: "Team" },
  "team.records": { label: "Beförderungen, Verwarnungen & Feedback dokumentieren", group: "Team" },
  "departments.manage": { label: "Abteilungen verwalten", group: "Team" },
  "roles.manage": { label: "Rollen & Rechte verwalten", group: "Team" },
  "users.manage": { label: "Benutzerkonten & Sessions verwalten", group: "Team" },

  "absences.request": { label: "Abwesenheiten beantragen", group: "Abwesenheiten" },
  "absences.view": { label: "Abwesenheiten aller ansehen", group: "Abwesenheiten" },
  "absences.manage": { label: "Abwesenheiten genehmigen", group: "Abwesenheiten" },

  "calendar.view": { label: "Kalender ansehen", group: "Organisation" },
  "calendar.create": { label: "Termine erstellen", group: "Organisation" },
  "calendar.edit": { label: "Termine anderer bearbeiten", group: "Organisation" },
  "tasks.view": { label: "Aufgaben ansehen", group: "Organisation" },
  "tasks.create": { label: "Aufgaben erstellen", group: "Organisation" },
  "tasks.manage": { label: "Alle Aufgaben bearbeiten & löschen", group: "Organisation" },
  "announcements.view": { label: "Ankündigungen ansehen", group: "Organisation" },
  "announcements.manage": { label: "Ankündigungen verwalten", group: "Organisation" },
  "documents.view": { label: "Dokumente ansehen", group: "Organisation" },
  "documents.manage": { label: "Dokumente verwalten", group: "Organisation" },

  "tickets.view": { label: "Tickets ansehen", group: "Support" },
  "tickets.reply": { label: "Auf Tickets antworten", group: "Support" },
  "tickets.edit": { label: "Tickets bearbeiten (zuweisen, Priorität, Kategorie)", group: "Support" },
  "tickets.close": { label: "Tickets schließen & wieder öffnen", group: "Support" },
  "tickets.delete": { label: "Tickets löschen & archivieren", group: "Support" },

  "applications.view": { label: "Bewerbungen ansehen", group: "Bewerbungen" },
  "applications.edit": { label: "Bewerbungen bearbeiten", group: "Bewerbungen" },
  "applications.decide": { label: "Bewerbungen annehmen/ablehnen", group: "Bewerbungen" },
  "applications.configure": { label: "Bewerbungsformular konfigurieren", group: "Bewerbungen" },

  "analytics.view": { label: "Statistiken ansehen", group: "Analytics" },

  "discord.view": { label: "Discord-Status ansehen", group: "Discord" },
  "discord.manage": { label: "Discord-Einstellungen verwalten", group: "Discord" },
  "bot.configure": { label: "Bot-Einstellungen & Module verwalten", group: "Discord" },
  "bot.moderate": { label: "Moderationsfälle ansehen & bearbeiten", group: "Discord" },

  "platform.manage": { label: "QwickDesk-Team: alle Server sehen & Bereiche freischalten", group: "Plattform" },

  "audit.view": { label: "Audit-Log ansehen", group: "System" },
  "settings.manage": { label: "Einstellungen bearbeiten", group: "System" },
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
  { name: "Owner", color: "#f59e0b", position: OWNER_POSITION, description: "Vollzugriff auf alle Bereiche", permissions: "ALL" },
  { name: "Administrator", color: "#ef4444", position: 900, description: "Verwaltung von System, Team und Discord", permissions: "ALL" },
  {
    name: "Management", color: "#8b5cf6", position: 800, description: "Teamführung und Entscheidungen",
    permissions: ["dashboard.view", "messages.use", "team.view", "team.manage", "team.internal", "team.records", "departments.manage",
      "absences.request", "absences.view", "absences.manage", "calendar.view", "calendar.create", "calendar.edit", "tasks.view",
      "tasks.create", "tasks.manage", "announcements.view", "announcements.manage", "documents.view", "documents.manage",
      "tickets.view", "tickets.reply", "tickets.edit", "tickets.close", "tickets.delete", "applications.view", "applications.edit",
      "applications.decide", "applications.configure", "analytics.view", "discord.view", "audit.view"],
  },
  {
    name: "Teamleitung", color: "#3b82f6", position: 700, description: "Leitung einzelner Abteilungen",
    permissions: ["dashboard.view", "messages.use", "team.view", "team.internal", "team.records", "absences.request", "absences.view",
      "absences.manage", "calendar.view", "calendar.create", "calendar.edit", "tasks.view", "tasks.create", "tasks.manage",
      "announcements.view", "announcements.manage", "documents.view", "documents.manage", "tickets.view", "tickets.reply",
      "tickets.edit", "tickets.close", "applications.view", "applications.edit", "applications.decide", "analytics.view", "discord.view"],
  },
  {
    name: "Moderator", color: "#10b981", position: 500, description: "Moderation und Support",
    permissions: ["dashboard.view", "messages.use", "team.view", "absences.request", "calendar.view", "calendar.create", "tasks.view",
      "tasks.create", "announcements.view", "documents.view", "tickets.view", "tickets.reply", "tickets.edit", "tickets.close",
      "applications.view", "applications.edit"],
  },
  {
    name: "Supporter", color: "#06b6d4", position: 400, description: "Bearbeitung von Support-Tickets",
    permissions: ["dashboard.view", "messages.use", "team.view", "absences.request", "calendar.view", "tasks.view", "tasks.create",
      "announcements.view", "documents.view", "tickets.view", "tickets.reply", "tickets.close"],
  },
  {
    name: "Designer", color: "#ec4899", position: 300, description: "Design & Medien",
    permissions: ["dashboard.view", "messages.use", "team.view", "absences.request", "calendar.view", "tasks.view", "tasks.create",
      "announcements.view", "documents.view"],
  },
  {
    name: "Developer", color: "#6366f1", position: 300, description: "Entwicklung",
    permissions: ["dashboard.view", "messages.use", "team.view", "absences.request", "calendar.view", "tasks.view", "tasks.create",
      "announcements.view", "documents.view", "discord.view"],
  },
  { name: "Bewerber", color: "#64748b", position: 10, description: "Bewerber ohne internen Zugriff", permissions: [] },
];
