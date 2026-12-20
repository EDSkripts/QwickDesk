import type { ModuleKey } from "@/lib/bot/modules";

export const MODULE_ROUTES: Record<ModuleKey, string> = {
  welcome: "/bot/welcome",
  applications: "/applications/panel",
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
  { href: "/bot", label: "Übersicht", icon: "LayoutGrid" },
  { href: "/bot/general", label: "Kanäle & Rollen", icon: "Cable" },
  { href: "/bot/tickets", label: "Ticket-Panel", icon: "Ticket" },
  { href: "/bot/roles", label: "Rollen-Synchronisation", icon: "RefreshCcw" },
] as const;
