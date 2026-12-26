import type { PermissionKey } from "./permissions";
import { t } from "@/lib/i18n";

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
    get title() { return t("QwickDesk-Team"); },
    items: [
      { get label() { return t("Serverübersicht"); }, href: "/platform/servers", icon: "Globe", platform: true },
      { get label() { return t("Wartungsarbeiten"); }, href: "/platform/maintenance", icon: "Wrench", platform: true },
      { get label() { return t("Zugang"); }, href: "/platform/access", icon: "Lock", platform: true },
      { get label() { return t("Partner"); }, href: "/platform/partners", icon: "Handshake", platform: true },
      { get label() { return t("Social-Zugänge"); }, href: "/platform/social", icon: "KeyRound", platform: true },
    ],
  },
  { title: "Dashboard", items: [{ get label() { return t("Übersicht"); }, href: "/dashboard", icon: "LayoutDashboard", perm: "dashboard.view" }, { get label() { return t("Meine Server"); }, href: "/servers", icon: "Server" }] },
  {
    title: "Team",
    items: [
      { get label() { return t("Teammitglieder"); }, href: "/team", icon: "Users", perm: "team.view" },
      { get label() { return t("Abteilungen"); }, href: "/team/departments", icon: "Building2", perm: "team.view" },
      { get label() { return t("Rollen & Rechte"); }, href: "/team/roles", icon: "ShieldCheck", perm: "roles.manage" },
      { get label() { return t("Abwesenheiten"); }, href: "/team/absences", icon: "Plane", perm: ["absences.request", "absences.view"] },
    ],
  },
  {
    get title() { return t("Organisation"); },
    items: [
      { get label() { return t("Kalender"); }, href: "/calendar", icon: "CalendarDays", perm: "calendar.view" },
      { get label() { return t("Aufgaben"); }, href: "/tasks", icon: "SquareKanban", perm: "tasks.view", badge: "tasks" },
      { get label() { return t("Ankündigungen"); }, href: "/announcements", icon: "Megaphone", perm: "announcements.view", badge: "announcements" },
      { label: "Chat", href: "/chat", icon: "MessagesSquare", perm: "messages.use", badge: "chat" },
      { get label() { return t("Nachrichten"); }, href: "/messages", icon: "Mail", perm: "messages.use", badge: "messages" },
      { get label() { return t("Dokumente"); }, href: "/documents", icon: "FileText", perm: "documents.view" },
    ],
  },
  {
    title: "Support",
    teamHidden: true,
    items: [
      { get label() { return t("Ticketübersicht"); }, href: "/tickets", icon: "Inbox", perm: "tickets.view" },
      { get label() { return t("Offene Tickets"); }, href: "/tickets?view=open", icon: "CircleDot", perm: "tickets.view", badge: "tickets" },
      { get label() { return t("Meine Tickets"); }, href: "/tickets?view=mine", icon: "UserCheck", perm: "tickets.view" },
      { get label() { return t("Geschlossene Tickets"); }, href: "/tickets?view=closed", icon: "CircleCheck", perm: "tickets.view" },
      { get label() { return t("Antwortvorlagen"); }, href: "/tickets/templates", icon: "FileText", perm: "tickets.reply" },
    ],
  },
  {
    title: "Community",
    teamHidden: true,
    items: [
      { get label() { return t("Vorschläge"); }, href: "/community/suggestions", icon: "Lightbulb", perm: ["bot.configure", "bot.moderate"], badge: "suggestions", module: "suggestions" },
      { get label() { return t("Bewertungen"); }, href: "/community/reviews", icon: "Star", perm: ["bot.configure", "bot.moderate"], module: "reviews" },
    ],
  },
  {
    get title() { return t("Musik"); },
    items: [{ get label() { return t("Musik-Bot"); }, href: "/music", icon: "Music", perm: "bot.configure" }],
  },
  {
    title: "Analytics",
    items: [
      { get label() { return t("Teamstatistiken"); }, href: "/analytics?tab=team", icon: "ChartPie", perm: "analytics.view" },
      { get label() { return t("Ticketstatistiken"); }, href: "/analytics?tab=tickets", icon: "ChartColumn", perm: "analytics.view" },
      { get label() { return t("Bewerbungsstatistiken"); }, href: "/analytics?tab=applications", icon: "ChartLine", perm: "analytics.view" },
      { get label() { return t("Bewertungsstatistiken"); }, href: "/analytics?tab=reviews", icon: "Star", perm: "analytics.view" },
      { get label() { return t("Aktivitätsberichte"); }, href: "/analytics?tab=activity", icon: "Activity", perm: "analytics.view" },
    ],
  },
  {
    title: "Discord",
    items: [
      { get label() { return t("Bot-Status"); }, href: "/discord", icon: "Bot", perm: "discord.view" },
      { get label() { return t("Bot-Einstellungen"); }, href: "/bot", icon: "SlidersHorizontal", perm: "bot.configure" },
      { get label() { return t("Bewerbungen"); }, href: "/applications", icon: "ClipboardList", perm: "applications.view", badge: "applications", module: "applications", teamHidden: true },
      { label: "Moderation", href: "/moderation", icon: "Gavel", perm: "bot.moderate" },
      { get label() { return t("Discord-Protokolle"); }, href: "/discord/logs", icon: "ScrollText", perm: "discord.view" },
    ],
  },
  {
    title: "System",
    items: [
      { get label() { return t("Audit-Log"); }, href: "/audit", icon: "History", perm: "audit.view" },
      { get label() { return t("Statusseite"); }, href: "/system/status", icon: "Activity", perm: "settings.manage" },
      { get label() { return t("Benachrichtigungen"); }, href: "/notifications", icon: "Bell", badge: "notifications" },
      { label: "Apps & Downloads", href: "/downloads", icon: "Download" },
      { get label() { return t("Einstellungen"); }, href: "/settings", icon: "Settings", perm: ["settings.manage", "users.manage"] },
    ],
  },
];
