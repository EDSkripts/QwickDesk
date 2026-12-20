import { z } from "zod";

/** Gespeichertes Embed (EmbedMessage.data) – gemeinsam für Dashboard und Bot. */
export const embedDataSchema = z.object({
  content: z.string().max(2000).default(""),
  title: z.string().max(256).default(""),
  url: z.union([z.literal(""), z.url({ protocol: /^https?$/ })]).default(""),
  description: z.string().max(4000).default(""),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#3f90ff"),
  author: z.string().max(256).default(""),
  footer: z.string().max(2048).default(""),
  timestamp: z.boolean().default(false),
  thumbnailAssetId: z.string().nullable().default(null),
  imageAssetId: z.string().nullable().default(null),
  fields: z.array(z.object({ name: z.string().min(1).max(256), value: z.string().min(1).max(1024), inline: z.boolean().default(false) })).max(25).default([]),
});
export type EmbedData = z.output<typeof embedDataSchema>;

export function hasEmbedContent(d: EmbedData) {
  return !!(d.title || d.description || d.fields.length || d.imageAssetId || d.thumbnailAssetId || d.author || d.footer);
}
