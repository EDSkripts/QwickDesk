/** Team-Chat: reine Hilfsfunktionen (Web + Tests). */
export const CHAT_MAX = 4000;

/** @benutzername-Erwähnungen finden (nur bekannte Benutzernamen, ohne Groß-/Kleinschreibung). */
export function extractMentions(body: string, usernames: string[]) {
  const known = new Map(usernames.map((u) => [u.toLowerCase(), u]));
  const out = new Set<string>();
  for (const m of body.matchAll(/(^|[\s(])@([\w.-]{2,32})/g)) {
    const hit = known.get(m[2].toLowerCase());
    if (hit) out.add(hit);
  }
  return [...out];
}

/** @everyone / @team benachrichtigen alle im Chat */
export function mentionsEveryone(body: string) {
  return /(^|\s)@(everyone|team|alle)\b/i.test(body);
}

/** Text in Teile zerlegen: Links, @Erwähnungen und `Code` hervorheben */
export type ChatPart = { t: "text" | "link" | "mention" | "code"; v: string };
export function chatParts(body: string): ChatPart[] {
  const out: ChatPart[] = [];
  const re = /(https?:\/\/[^\s<>"]+)|(`[^`\n]+`)|((?:^|(?<=[\s(]))@[\w.-]{2,32})/g;
  let last = 0;
  for (const m of body.matchAll(re)) {
    if (m.index! > last) out.push({ t: "text", v: body.slice(last, m.index) });
    if (m[1]) out.push({ t: "link", v: m[1] });
    else if (m[2]) out.push({ t: "code", v: m[2].slice(1, -1) });
    else out.push({ t: "mention", v: m[0] });
    last = m.index! + m[0].length;
  }
  if (last < body.length) out.push({ t: "text", v: body.slice(last) });
  return out;
}

/** Kanäle, die ein Nutzer sehen darf: alle öffentlichen + private, in denen er Mitglied ist (Prisma-Filter). */
export const visibleChannels = (userId: string) => ({ archived: false, OR: [{ private: false }, { members: { some: { userId } } }] });
