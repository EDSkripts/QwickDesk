/** Namen der eingebauten Slash-Befehle – eigene Befehle dürfen sie nicht verwenden. */
export const RESERVED_COMMANDS = [
  "ticket", "ticket-close", "ticket-claim", "ticket-add", "ticket-remove", "ticket-transcript", "bewerbung", "bewerbung-status",
  "termin", "team", "team-info", "task", "system-status", "setup", "umfrage",
  "warn", "warnings", "kick", "ban", "unban", "timeout", "untimeout", "clear", "case", "invites", "frage", "vorschlag",
  // englische Namen (gelten im Programm, siehe bot/localize.ts)
  "apply", "application-status", "events", "poll", "ask", "suggest",
] as const;

export const COMMAND_VARS = ["user", "username", "server", "channel", "memberCount"];
