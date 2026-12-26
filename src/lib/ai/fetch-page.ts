/**
 * Webseite als reinen Text für die Wissensbasis laden.
 * Schutz vor Missbrauch (SSRF): nur http(s), keine internen/privaten Adressen – auch nicht über Weiterleitungen –,
 * höchstens 2 MB, 15 Sekunden, nur HTML/Text.
 */
import { t } from "@/lib/i18n";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export const MAX_PAGE_BYTES = 2 * 1024 * 1024;
export const MAX_TEXT_CHARS = 60_000;

export class PageFetchError extends Error {}

/** Private, lokale und reservierte Adressen (IPv4 + IPv6). */
export function isPrivateIp(ip: string) {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return isPrivateIp(v.slice(7));
  return v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb") || v.startsWith("ff");
}

async function assertPublic(url: URL) {
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new PageFetchError(t("Nur http- und https-Adressen sind erlaubt."));
  if (url.username || url.password) throw new PageFetchError(t("Adressen mit Zugangsdaten sind nicht erlaubt."));
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) throw new PageFetchError(t("Interne Adressen sind nicht erlaubt."));
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => { throw new PageFetchError(t("Die Adresse konnte nicht aufgelöst werden.")); });
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) throw new PageFetchError(t("Interne Adressen sind nicht erlaubt."));
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß", euro: "€", copy: "©", ndash: "–", mdash: "—", hellip: "…", laquo: "«", raquo: "»", bdquo: "„", ldquo: "“", rdquo: "”" };

export function decodeEntities(s: string) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e] ?? m;
  });
}

/** HTML → lesbarer Text (Absätze bleiben erhalten). */
export function htmlToText(html: string) {
  const title = decodeEntities(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/\s+/g, " ").trim() ?? "");
  let body = html.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? html;
  body = body
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template|iframe|nav|footer|form)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|blockquote|pre)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<h([1-6])[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  const text = decodeEntities(body)
    .split("\n")
    .map((l) => l.replace(/[ \t ]+/g, " ").trim())
    .filter((l, i, arr) => l || (i > 0 && arr[i - 1]))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { title, text: text.length > MAX_TEXT_CHARS ? `${text.slice(0, MAX_TEXT_CHARS)}\n[… gekürzt]` : text };
}

export async function fetchPageText(raw: string): Promise<{ title: string; text: string; url: string }> {
  let url: URL;
  try { url = new URL(raw.trim()); } catch { throw new PageFetchError(t("Ungültige Adresse.")); }
  for (let hop = 0; hop < 4; hop++) {
    await assertPublic(url);
    const res = await fetch(url, {
      redirect: "manual", signal: AbortSignal.timeout(15_000),
      headers: { "user-agent": "Mozilla/5.0 (compatible; QwickDeskBot/1.0; Wissensbasis)", accept: "text/html,text/plain;q=0.9" },
    }).catch((e) => { throw new PageFetchError(e instanceof Error && e.name === "TimeoutError" ? t("Die Seite hat nicht rechtzeitig geantwortet.") : t("Die Seite ist nicht erreichbar.")); });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) throw new PageFetchError(t("Ungültige Weiterleitung."));
      url = new URL(loc, url);
      continue;
    }
    if (!res.ok) throw new PageFetchError(t("Die Seite antwortet mit Status {0}.", res.status));
    const type = res.headers.get("content-type") ?? "";
    if (!/text\/(html|plain)|application\/xhtml/.test(type)) throw new PageFetchError(t("Die Adresse liefert keine Webseite (nur HTML oder Text)."));
    if (Number(res.headers.get("content-length") ?? 0) > MAX_PAGE_BYTES) throw new PageFetchError(t("Die Seite ist zu groß (max. 2 MB)."));
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_PAGE_BYTES) { await reader.cancel(); throw new PageFetchError(t("Die Seite ist zu groß (max. 2 MB).")); }
      chunks.push(value);
    }
    const body = Buffer.concat(chunks).toString("utf8");
    const out = type.includes("text/plain") ? { title: "", text: body.slice(0, MAX_TEXT_CHARS) } : htmlToText(body);
    if (!out.text.trim()) throw new PageFetchError(t("Auf der Seite wurde kein Text gefunden (evtl. wird sie erst im Browser per JavaScript aufgebaut)."));
    return { ...out, url: url.toString() };
  }
  throw new PageFetchError(t("Zu viele Weiterleitungen."));
}
