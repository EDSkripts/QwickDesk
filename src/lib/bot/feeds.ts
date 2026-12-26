/**
 * Minimaler, abhängigkeitsfreier Parser für YouTube-/Atom- und RSS-Feeds.
 * Liefert die neuesten Einträge (neueste zuerst, wie im Feed).
 */
import { t } from "@/lib/i18n";
export type FeedItem = { id: string; title: string; url: string; author: string };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function decodeXml(s: string) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&(\w+);/g, (m, n: string) => ENTITIES[n] ?? m)
    .trim();
}

function tag(block: string, name: string) {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decodeXml(m[1]) : "";
}

function attr(block: string, name: string, attribute: string) {
  const m = block.match(new RegExp(`<${name}\\s[^>]*${attribute}="([^"]*)"`, "i"));
  return m ? decodeXml(m[1]) : "";
}

export function parseFeed(xml: string): FeedItem[] {
  const feedAuthor = tag(xml.split(/<(?:entry|item)[\s>]/i)[0] ?? "", "title");
  const entries = xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi);
  if (entries) {
    return entries.map((e) => {
      const url = attr(e, "link", "href") || tag(e, "link");
      const id = tag(e, "yt:videoId") || tag(e, "id") || url;
      const authorBlock = e.match(/<author[\s\S]*?<\/author>/i)?.[0] ?? "";
      return { id, title: tag(e, "title") || t("Ohne Titel"), url, author: tag(authorBlock, "name") || feedAuthor };
    }).filter((i) => i.id);
  }
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  return items.map((it) => {
    const url = tag(it, "link");
    return { id: tag(it, "guid") || url || tag(it, "title"), title: tag(it, "title") || t("Ohne Titel"), url, author: tag(it, "dc:creator") || tag(it, "author") || feedAuthor };
  }).filter((i) => i.id);
}

/** Neue Einträge seit lastId (älteste zuerst, max. limit). Ohne lastId: nichts posten, nur merken. */
export function newSince(items: FeedItem[], lastId: string | null, limit = 3): FeedItem[] {
  if (!lastId || !items.length) return [];
  const idx = items.findIndex((i) => i.id === lastId);
  const fresh = idx === -1 ? items.slice(0, 1) : items.slice(0, idx);
  return fresh.slice(0, limit).reverse();
}
