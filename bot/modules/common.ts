import { AttachmentBuilder, type GuildTextBasedChannel } from "discord.js";
import { db } from "@/lib/server/db";
import { readStoredFile } from "@/lib/server/storage";
import { getGuild } from "../context";

export const hex = (c: string) => parseInt(c.replace("#", ""), 16);

/** Lädt eine hochgeladene Bot-Datei als Discord-Anhang (null, wenn nicht vorhanden). */
export async function assetAttachment(assetId: string | null | undefined, name: string) {
  if (!assetId) return null;
  const a = await db.botAsset.findUnique({ where: { id: assetId } });
  if (!a) return null;
  const data = await readStoredFile(a.storagePath).catch(() => null);
  if (!data) return null;
  const ext = a.mime.split("/")[1]?.replace("jpeg", "jpg") ?? "png";
  const file = `${name}.${ext}`;
  return { file, attachment: new AttachmentBuilder(data, { name: file }) };
}

export async function textChannel(id: string | null | undefined): Promise<GuildTextBasedChannel | null> {
  if (!id) return null;
  const g = await getGuild();
  const c = g ? await g.channels.fetch(id).catch(() => null) : null;
  return c && c.isTextBased() && !c.isDMBased() ? (c as GuildTextBasedChannel) : null;
}

/** Discord-Emoji-Eingabe („🔔“ oder „<:name:id>“) → Komponenten-/Reaktions-Format. */
export function emojiOf(raw: string | null | undefined) {
  const s = raw?.trim();
  if (!s) return undefined;
  const m = s.match(/^<(a?):(\w+):(\d+)>$/);
  return m ? { id: m[3], name: m[2], animated: m[1] === "a" } : { name: s };
}

export function reactionKey(raw: string) {
  const e = emojiOf(raw);
  return e && "id" in e ? e.id! : e?.name ?? raw;
}
