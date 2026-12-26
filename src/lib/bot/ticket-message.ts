/**
 * Dashboard-Antworten im Ticketkanal als normale Discord-Nachricht (keine Einbettung).
 * Kein "server-only" – wird vom Bot-Prozess importiert.
 */
import { t } from "@/lib/i18n";
export const DISCORD_MESSAGE_LIMIT = 2000;

/** Die Nachricht, auf die im Dashboard geantwortet wurde. */
export type ReplyParent = { source: string; authorDiscordId: string | null; discordMessageId: string | null };

/**
 * Wie eine Dashboard-Antwort auf eine frühere Nachricht in Discord gesendet wird:
 * – Discord-Reply auf die Originalnachricht (falls sie in Discord existiert),
 * – genau der Autor der Originalnachricht wird gepingt, sonst niemand.
 * Stammt die Originalnachricht aus Discord, pingt der Reply selbst (repliedUser);
 * war sie eine Bot-Nachricht (Web-Antwort), würde der Reply den Bot pingen → stattdessen <@id> voranstellen.
 */
export function replyDelivery(parent: ReplyParent | null, botUserId?: string | null) {
  const target = parent?.authorDiscordId && /^\d{17,20}$/.test(parent.authorDiscordId) && parent.authorDiscordId !== botUserId ? parent.authorDiscordId : null;
  const reference = parent?.discordMessageId ? { messageReference: parent.discordMessageId, failIfNotExists: false } : undefined;
  const nativePing = !!(reference && target && parent?.source === "DISCORD");
  return {
    reply: reference,
    prefix: target && !nativePing ? `<@${target}> ` : "",
    allowedMentions: { parse: [] as never[], users: target && !nativePing ? [target] : [], repliedUser: nativePing },
  };
}

/** Erste Zeile: fetter Name + Rolle; darunter der Text. Zu lange Texte werden auf mehrere Nachrichten verteilt. */
export function webMessageParts(authorName: string, isStaff: boolean, content: string, limit = DISCORD_MESSAGE_LIMIT): string[] {
  const name = authorName.replace(/[*_~`|\\]/g, "").trim() || t("Unbekannt");
  const head = `**${name}** · ${isStaff ? "Team" : t("Nutzer")}`;
  const body = content.trim();
  if (!body) return [head];
  const parts: string[] = [];
  let rest = `${head}\n${body}`;
  while (rest.length > limit) {
    let cut = rest.lastIndexOf("\n", limit);
    if (cut < limit * 0.5) cut = rest.lastIndexOf(" ", limit);
    if (cut < limit * 0.5) cut = limit;
    parts.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
  }
  if (rest) parts.push(rest);
  return parts;
}
