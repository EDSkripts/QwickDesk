import type { PermissionKey } from "./permissions";

/** platform: nur für das QwickDesk-Team (Rolle in der Hauptverwaltung mit „platform.manage“) */
export type NavItem = { label: string; href: string; icon: string; perm?: PermissionKey | PermissionKey[]; badge?: string; platform?: boolean };
export type NavSection = { title: string; items: NavItem[] };

/** Sidebar-Struktur. Einträge werden serverseitig nach Berechtigungen gefiltert. */
export const NAVIGATION: NavSection[] = [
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
    items: [
      { label: "Ticketübersicht", href: "/tickets", icon: "Inbox", perm: "tickets.view" },
      { label: "Offene Tickets", href: "/tickets?view=open", icon: "CircleDot", perm: "tickets.view", badge: "tickets" },
      { label: "Meine Tickets", href: "/tickets?view=mine", icon: "UserCheck", perm: "tickets.view" },
      { label: "Geschlossene Tickets", href: "/tickets?view=closed", icon: "CircleCheck", perm: "tickets.view" },
      { label: "Antwortvorlagen", href: "/tickets/templates", icon: "FileText", perm: "tickets.reply" },
    ],
  },
  {
    title: "Bewerbungen",
    items: [
      { label: "Alle Bewerbungen", href: "/applications", icon: "ClipboardList", perm: "applications.view" },
      { label: "Neue Bewerbungen", href: "/applications?status=NEW", icon: "Sparkle", perm: "applications.view", badge: "applications" },
      { label: "In Bearbeitung", href: "/applications?status=IN_REVIEW", icon: "Hourglass", perm: "applications.view" },
      { label: "Angenommene", href: "/applications?status=ACCEPTED", icon: "BadgeCheck", perm: "applications.view" },
      { label: "Abgelehnte", href: "/applications?status=REJECTED", icon: "BadgeX", perm: "applications.view" },
      { label: "Formular", href: "/applications/form", icon: "ListChecks", perm: "applications.configure" },
      { label: "Discord-Panel", href: "/applications/panel", icon: "PanelTop", perm: "applications.configure" },
    ],
  },
  {
    title: "Community",
    items: [
      { label: "Vorschläge", href: "/community/suggestions", icon: "Lightbulb", perm: ["bot.configure", "bot.moderate"], badge: "suggestions" },
      { label: "Bewertungen", href: "/community/reviews", icon: "Star", perm: ["bot.configure", "bot.moderate"] },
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
      { label: "Moderation", href: "/moderation", icon: "Gavel", perm: "bot.moderate" },
      { label: "Discord-Protokolle", href: "/discord/logs", icon: "ScrollText", perm: "discord.view" },
    ],
  },
  {
    title: "QwickDesk-Team",
    items: [{ label: "Alle Server", href: "/platform/servers", icon: "Globe", platform: true }],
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
