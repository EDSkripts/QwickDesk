/**
 * Eingeschränkte Kanäle: erkennt, was eine Nachricht enthält, und ob sie im Kanal erlaubt ist.
 * Gemeinsam von Bot (Laufzeit) und Tests genutzt.
 */
import { t } from "@/lib/i18n";
export type RestrictRule = { commands: boolean; images: boolean; videos: boolean };
export type MessageShape = {
  content: string;
  attachments: { contentType?: string | null; name?: string | null }[];
  embeds: { type?: string | null }[];
};

const IMG = /\.(png|jpe?g|gif|webp|avif|bmp)(\?\S*)?$/i;
const VID = /\.(mp4|webm|mov|m4v|mkv)(\?\S*)?$/i;

export function parsePrefixes(s: string) {
  return s.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean).slice(0, 10);
}

export function classifyMessage(m: MessageShape, prefixes: string[]) {
  let image = false;
  let video = false;
  for (const a of m.attachments) {
    const type = a.contentType ?? "";
    const name = a.name ?? "";
    if (type.startsWith("image/") || IMG.test(name)) image = true;
    else if (type.startsWith("video/") || VID.test(name)) video = true;
  }
  for (const e of m.embeds) {
    if (e.type === "image" || e.type === "gifv") image = true;
    if (e.type === "video") video = true;
  }
  for (const url of m.content.match(/https?:\/\/\S+/g) ?? []) {
    if (IMG.test(url)) image = true;
    if (VID.test(url)) video = true;
  }
  const text = m.content.trim();
  const command = !!text && prefixes.some((p) => text.startsWith(p));
  return { image, video, command };
}

export function isAllowed(rule: RestrictRule, kind: ReturnType<typeof classifyMessage>) {
  return (rule.images && kind.image) || (rule.videos && kind.video) || (rule.commands && kind.command);
}

/** „Bilder und Videos“ – für die Hinweisnachricht */
export function allowedLabel(rule: RestrictRule) {
  const parts = [rule.images && t("Bilder"), rule.videos && "Videos", rule.commands && t("Befehle")].filter(Boolean) as string[];
  if (!parts.length) return t("keine Nachrichten");
  return parts.length === 1 ? parts[0] : t("{0} und {1}", parts.slice(0, -1).join(", "), parts[parts.length - 1]);
}
