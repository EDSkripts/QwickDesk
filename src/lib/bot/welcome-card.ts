/**
 * Willkommenskarte als PNG: Hintergrund (Farbe oder Bild), Zierstreifen, halbtransparente Fläche,
 * runder Avatar mit Rahmen, Titel und Untertitel. Gerendert mit sharp (SVG + Ebenen) –
 * im Docker-Image liefern ttf-dejavu + fontconfig die Schriften.
 * Gemeinsam genutzt vom Bot (echte Karte) und vom Dashboard (Vorschau).
 */
import sharp, { type OverlayOptions } from "sharp";
import type { ModuleConfig } from "./modules";
import { CARD_FONTS } from "./card-fonts";

export { CARD_FONTS };

export type CardConfig = ModuleConfig<"welcome">["card"];

export const CARD_W = 1024;
export const CARD_H = 450;
const AVATAR = 180;
const AVATAR_X = CARD_W / 2;
const AVATAR_Y = 150;


export function escapeXml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);
}

/** Schriftgröße so wählen, dass der Text in die Breite passt (grobe Zeichenbreite ≈ 0,58 em). */
export function fitFontSize(text: string, maxWidth: number, max: number, min: number) {
  const len = Math.max(1, [...text].length);
  return Math.max(min, Math.min(max, Math.floor(maxWidth / (len * 0.58))));
}

function clip(s: string, n: number) {
  const chars = [...s.trim()];
  return chars.length > n ? `${chars.slice(0, n - 1).join("")}…` : chars.join("");
}

function overlaySvg(c: CardConfig, title: string, subtitle: string) {
  const font = CARD_FONTS[c.font].family;
  const t = clip(title, 70), st = clip(subtitle, 70);
  const tSize = fitFontSize(t, CARD_W - 140, 40, 18);
  const sSize = fitFontSize(st, CARD_W - 140, 26, 14);
  const streak = `<defs>
      <linearGradient id="sg" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${c.accentColor}" stop-opacity="0"/><stop offset="0.45" stop-color="${c.accentColor}" stop-opacity="0.95"/><stop offset="0.75" stop-color="${c.accentColor}" stop-opacity="0.6"/><stop offset="1" stop-color="${c.accentColor}" stop-opacity="0"/></linearGradient>
      <filter id="sb" x="-50%" y="-10%" width="200%" height="120%"><feGaussianBlur stdDeviation="9"/></filter>
    </defs>
    <g transform="translate(905 225) rotate(14)">
      <rect x="-14" y="-235" width="28" height="470" fill="url(#sg)" opacity="0.35" filter="url(#sb)"/>
      <rect x="-1.6" y="-235" width="3.2" height="470" rx="1.6" fill="url(#sg)"/>
    </g>`;
  const stripes = !c.stripes ? "" : c.decor === "streak" ? streak
    : `<polygon points="0,0 95,0 250,${CARD_H} 155,${CARD_H}" fill="${c.accentColor}"/>
       <polygon points="112,0 126,0 281,${CARD_H} 267,${CARD_H}" fill="#ffffff" fill-opacity="0.85"/>
       <polygon points="805,0 885,0 1040,${CARD_H} 960,${CARD_H}" fill="${c.accentColor}"/>
       <polygon points="770,0 784,0 939,${CARD_H} 925,${CARD_H}" fill="#ffffff" fill-opacity="0.85"/>`;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}">
  ${c.decor === "stripes" ? stripes : ""}
  <rect x="34" y="18" width="${CARD_W - 68}" height="${CARD_H - 36}" rx="10" fill="${c.overlayColor}" fill-opacity="${(c.overlayOpacity / 100).toFixed(2)}"/>
  <circle cx="${AVATAR_X}" cy="${AVATAR_Y}" r="${AVATAR / 2 + 7}" fill="${c.accentColor}"/>
  <text x="${CARD_W / 2}" y="322" text-anchor="middle" font-family="${escapeXml(font)}" font-size="${tSize}" font-weight="600" fill="${c.textColor}">${escapeXml(t)}</text>
  <text x="${CARD_W / 2}" y="${322 + tSize * 0.6 + sSize + 4}" text-anchor="middle" font-family="${escapeXml(font)}" font-size="${sSize}" fill="${c.textColor}" fill-opacity="0.75">${escapeXml(st)}</text>
  ${c.decor === "streak" ? stripes : ""}
</svg>`);
}

/** Platzhalter-Avatar (Vorschau oder wenn Discord kein Bild liefert). */
function placeholderAvatar(name: string, accent: string) {
  const letter = escapeXml(([...name.trim()][0] ?? "?").toUpperCase());
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${AVATAR}" height="${AVATAR}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${accent}"/><stop offset="1" stop-color="#111111"/></linearGradient></defs>
  <rect width="${AVATAR}" height="${AVATAR}" fill="url(#g)"/>
  <text x="50%" y="58%" text-anchor="middle" dominant-baseline="middle" font-family="${escapeXml(CARD_FONTS.sans.family)}" font-size="84" font-weight="700" fill="#ffffff">${letter}</text>
</svg>`);
}

const circleMask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${AVATAR}" height="${AVATAR}"><circle cx="${AVATAR / 2}" cy="${AVATAR / 2}" r="${AVATAR / 2}" fill="#fff"/></svg>`);

export async function renderWelcomeCard(opts: {
  config: CardConfig;
  title: string;
  subtitle: string;
  avatar?: Buffer | null;
  background?: Buffer | null;
  fallbackName?: string;
}): Promise<Buffer> {
  const c = opts.config;
  const layers: OverlayOptions[] = [];
  if (opts.background) {
    const bg = await sharp(opts.background).resize(CARD_W, CARD_H, { fit: "cover" }).png().toBuffer().catch(() => null);
    if (bg) layers.push({ input: bg, left: 0, top: 0 });
  }
  layers.push({ input: overlaySvg(c, opts.title, opts.subtitle), left: 0, top: 0 });

  const rawAvatar = opts.avatar ?? placeholderAvatar(opts.fallbackName ?? opts.title, c.accentColor);
  const avatar = await sharp(rawAvatar).resize(AVATAR, AVATAR, { fit: "cover" }).composite([{ input: circleMask, blend: "dest-in" }]).png().toBuffer()
    .catch(() => sharp(placeholderAvatar(opts.fallbackName ?? "?", c.accentColor)).composite([{ input: circleMask, blend: "dest-in" }]).png().toBuffer());
  layers.push({ input: avatar, left: AVATAR_X - AVATAR / 2, top: AVATAR_Y - AVATAR / 2 });

  return sharp({ create: { width: CARD_W, height: CARD_H, channels: 4, background: c.backgroundColor } }).composite(layers).png().toBuffer();
}

/** Bild von einer URL laden (Discord-Avatar); null bei Fehler. Nur https, max. 8 MB, 10 s. */
export async function fetchImage(url: string): Promise<Buffer | null> {
  if (!url.startsWith("https://")) return null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(10_000), redirect: "follow" });
    if (!r.ok) return null;
    const len = Number(r.headers.get("content-length") ?? 0);
    if (len > 8 * 1024 * 1024) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    return buf.length > 8 * 1024 * 1024 ? null : buf;
  } catch {
    return null;
  }
}
