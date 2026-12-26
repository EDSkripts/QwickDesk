import { EmbedBuilder, type AttachmentBuilder } from "discord.js";
import { t } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { embedDataSchema, hasEmbedContent } from "@/lib/bot/embed-data";
import { assetAttachment, hex, textChannel } from "./common";

export async function sendEmbed(embedId: string) {
  const e = await db.embedMessage.findUnique({ where: { id: embedId } });
  if (!e) return t("gelöscht");
  const ch = await textChannel(e.channelId);
  if (!ch) throw new Error(t("Kanal für die Embed-Nachricht nicht gefunden oder kein Textkanal"));
  const d = embedDataSchema.parse(e.data ?? {});
  const files: AttachmentBuilder[] = [];
  const embeds: EmbedBuilder[] = [];
  if (hasEmbedContent(d)) {
    const b = new EmbedBuilder().setColor(hex(d.color));
    if (d.title) b.setTitle(d.title);
    if (d.url && d.title) b.setURL(d.url);
    if (d.description) b.setDescription(d.description);
    if (d.author) b.setAuthor({ name: d.author });
    if (d.footer) b.setFooter({ text: d.footer });
    if (d.timestamp) b.setTimestamp();
    if (d.fields.length) b.addFields(d.fields);
    const img = await assetAttachment(d.imageAssetId, "image");
    if (img) { files.push(img.attachment); b.setImage(`attachment://${img.file}`); }
    const th = await assetAttachment(d.thumbnailAssetId, "thumbnail");
    if (th) { files.push(th.attachment); b.setThumbnail(`attachment://${th.file}`); }
    embeds.push(b);
  }
  const payload = { content: d.content || null, embeds, files, allowedMentions: { parse: ["roles" as const, "users" as const] } };
  const existing = e.messageId ? await ch.messages.fetch(e.messageId).catch(() => null) : null;
  const msg = existing ? await existing.edit({ ...payload, attachments: [] }) : await ch.send({ ...payload, content: payload.content ?? undefined });
  await db.embedMessage.update({ where: { id: e.id }, data: { messageId: msg.id, sentAt: new Date() } });
  return existing ? "aktualisiert" : "gesendet";
}
