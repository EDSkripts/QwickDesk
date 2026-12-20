import type { PermissionKey } from "./permissions";

/**
 * platform: nur für das QwickDesk-Team (Rolle in der Hauptverwaltung mit „platform.manage“)
 * module: gehört zu einem Modul, das pro Server gesperrt sein kann – dann steht dort „In Arbeit“
 * teamHidden: im Team-Panel (QwickDesk-Team ohne gewählten Server) ausgeblendet
 */
export type NavItem = { label: string; href: string; icon: string; perm?: PermissionKey | PermissionKey[]; badge?: string; platform?: boolean; module?: string; teamHidden?: boolean; wip?: boolean };
export type NavSection = { title: string; items: NavItem[]; teamHidden?: boolean };

/** Sidebar-Struktur. Einträge werden serverseitig nach Berechtigungen gefiltert. */
export const NAVIGATION: NavSection[] = [
  {
    title: "QwickDesk-Team",
    items: [
      { label: "Serverübersicht", href: "/platform/servers", icon: "Globe", platform: true },
      { label: "Wartungsarbeiten", href: "/platform/maintenance", icon: "Wrench", platform: true },
      { label: "Partner", href: "/platform/partners", icon: "Handshake", platform: true },
      { label: "Social-Zugänge", href: "/platform/social", icon: "KeyRound", platform: true },
    ],
  },
  { title: "Dashboard", items: [{ label: "Übersicht", href: "/dashboard", icon: "LayoutDashboard", perm: "dashboard.view" }, { label: "Meine Server", href: "/servers", icon: "Server" }] },
  {
    title: "Team",
    items: [
      { label: "Teammitglieder", href: "/team", icon: "Users", perm: "team.view" },
      { label: "Abteilungen", href: "/team/departments", icon: "Building2", perm: "team.view" },
      { label: "Rollen & Rechte", href: "/team/roles", icon: "ShieldCheck", perm: "roles.manage" },
      { label: "Abwesenheiten", href: "/team/absences", icon: "Plane", perm: ["absences.request", "absences.view"] },
    ],
  },
  {
    title: "Organisation",
    items: [
      { label: "Kalender", href: "/calendar", icon: "CalendarDays", perm: "calendar.view" },
      { label: "Aufgaben", href: "/tasks", icon: "SquareKanban", perm: "tasks.view", badge: "tasks" },
      { label: "Ankündigungen", href: "/announcements", icon: "Megaphone", perm: "announcements.view", badge: "announcements" },
      { label: "Chat", href: "/chat", icon: "MessagesSquare", perm: "messages.use", badge: "chat" },
      { label: "Nachrichten", href: "/messages", icon: "Mail", perm: "messages.use", badge: "messages" },
      { label: "Dokumente", href: "/documents", icon: "FileText", perm: "documents.view" },
    ],
  },
  {
    title: "Support",
    teamHidden: true,
    items: [
      { label: "Ticketübersicht", href: "/tickets", icon: "Inbox", perm: "tickets.view" },
      { label: "Offene Tickets", href: "/tickets?view=open", icon: "CircleDot", perm: "tickets.view", badge: "tickets" },
      { label: "Meine Tickets", href: "/tickets?view=mine", icon: "UserCheck", perm: "tickets.view" },
      { label: "Geschlossene Tickets", href: "/tickets?view=closed", icon: "CircleCheck", perm: "tickets.view" },
      { label: "Antwortvorlagen", href: "/tickets/templates", icon: "FileText", perm: "tickets.reply" },
    ],
  },
  {
    title: "Community",
    teamHidden: true,
    items: [
      { label: "Vorschläge", href: "/community/suggestions", icon: "Lightbulb", perm: ["bot.configure", "bot.moderate"], badge: "suggestions", module: "suggestions" },
      { label: "Bewertungen", href: "/community/reviews", icon: "Star", perm: ["bot.configure", "bot.moderate"], module: "reviews" },
    ],
  },
  {
    title: "Musik",
    items: [{ label: "Musik-Bot", href: "/music", icon: "Music", perm: "bot.configure" }],
  },
  {
    title: "Analytics",
    items: [
      { label: "Teamstatistiken", href: "/analytics?tab=team", icon: "ChartPie", perm: "analytics.view" },
      { label: "Ticketstatistiken", href: "/analytics?tab=tickets", icon: "ChartColumn", perm: "analytics.view" },
      { label: "Bewerbungsstatistiken", href: "/analytics?tab=applications", icon: "ChartLine", perm: "analytics.view" },
      { label: "Bewertungsstatistiken", href: "/analytics?tab=reviews", icon: "Star", perm: "analytics.view" },
      { label: "Aktivitätsberichte", href: "/analytics?tab=activity", icon: "Activity", perm: "analytics.view" },
    ],
  },
  {
    title: "Discord",
    items: [
      { label: "Bot-Status", href: "/discord", icon: "Bot", perm: "discord.view" },
      { label: "Bot-Einstellungen", href: "/bot", icon: "SlidersHorizontal", perm: "bot.configure" },
      { label: "Bewerbungen", href: "/applications", icon: "ClipboardList", perm: "applications.view", badge: "applications", module: "applications", teamHidden: true },
      { label: "Moderation", href: "/moderation", icon: "Gavel", perm: "bot.moderate" },
      { label: "Discord-Protokolle", href: "/discord/logs", icon: "ScrollText", perm: "discord.view" },
    ],
  },
  {
    title: "System",
    items: [
      { label: "Audit-Log", href: "/audit", icon: "History", perm: "audit.view" },
      { label: "Statusseite", href: "/system/status", icon: "Activity", perm: "settings.manage" },
      { label: "Benachrichtigungen", href: "/notifications", icon: "Bell", badge: "notifications" },
      { label: "Apps & Downloads", href: "/downloads", icon: "Download" },
      { label: "Einstellungen", href: "/settings", icon: "Settings", perm: ["settings.manage", "users.manage"] },
    ],
  },
];
