import type { ModuleKey } from "@/lib/bot/modules";
import { t } from "@/lib/i18n";

export const MODULE_ROUTES: Record<ModuleKey, string> = {
  welcome: "/bot/welcome",
  applications: "/applications",
  statusPanel: "/status",
  reactionRoles: "/bot/reaction-roles",
  moderation: "/bot/moderation",
  automations: "/bot/automations",
  customCommands: "/bot/commands",
  invites: "/bot/invites",
  polls: "/bot/polls",
  suggestions: "/bot/suggestions",
  reviews: "/bot/reviews",
  embeds: "/bot/embeds",
  statsChannels: "/bot/stats",
  tempChannels: "/bot/temp-channels",
  social: "/bot/social",
  antiRaid: "/bot/anti-raid",
  waitingRoom: "/bot/waiting-room",
  captcha: "/bot/captcha",
  serverLog: "/bot/server-log",
  honeypot: "/bot/honeypot",
  restrictedChannels: "/bot/restricted-channels",
  ai: "/bot/ai",
  music: "/music",
};

export const CORE_ROUTES = [
  { href: "/bot", get label() { return t("Übersicht"); }, icon: "LayoutGrid" },
  { href: "/bot/general", get label() { return t("Kanäle & Rollen"); }, icon: "Cable" },
  { href: "/bot/tickets", get label() { return t("Ticket-Panel"); }, icon: "Ticket" },
  { href: "/bot/roles", get label() { return t("Rollen-Synchronisation"); }, icon: "RefreshCcw" },
] as const;
