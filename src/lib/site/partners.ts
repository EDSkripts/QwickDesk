/** Partner auf der Startseite und der Partnerseite. Rein (ohne Datenbank) – auch in Tests nutzbar. */
import { t } from "@/lib/i18n";
export type Partner = {
  id: string;
  name: string;
  url: string;
  /** Statischer Pfad („/brand/partners/…“) oder hochgeladene Datei („upload:<Pfad>“). */
  logo: string;
  description: string;
  enabled: boolean;
};

export const PARTNERS_KEY = "site:partners";
export const MAX_PARTNERS = 30;

export const DEFAULT_PARTNERS: Partner[] = [
  { id: "forgehost", name: "ForgeHost", url: "https://forgehost.de/", logo: "/brand/partners/forgehost.webp", get description() { return t("Server-Hosting, auf dem QwickDesk läuft."); }, enabled: true },
  { id: "maavim", name: "Maavim", url: "https://maavim.com/", logo: "/brand/partners/maavim.webp", description: "The next chapter.", enabled: true },
  { id: "real-modding", name: "Real Modding", url: "https://real-modding.tebex.store/", logo: "/brand/partners/real-modding.webp", get description() { return t("Mods und Skripte im Tebex-Store."); }, enabled: true },
  { id: "partnergiveaways", name: "Partner Giveaways", url: "https://partnergiveaways.com/", logo: "/brand/partners/partnergiveaways.webp", get description() { return t("Gewinnspiele mit Partner-Communitys."); }, enabled: true },
];

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function isSafeUrl(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export function isValidLogo(logo: string) {
  return /^\/brand\/partners\/[\w.-]+\.(webp|png|jpe?g|svg)$/.test(logo) || /^upload:[\w/-]+\.(webp|png|jpe?g|gif)$/.test(logo);
}

/** Liest die gespeicherte Liste. Ohne gespeicherte Liste gelten die Startpartner. */
export function parsePartners(value: unknown): Partner[] {
  if (!Array.isArray(value)) return DEFAULT_PARTNERS;
  const out: Partner[] = [];
  for (const v of value) {
    if (!isRecord(v)) continue;
    const p: Partner = {
      id: str(v.id, 64), name: str(v.name, 80), url: str(v.url, 300), logo: str(v.logo, 300),
      description: str(v.description, 200), enabled: v.enabled !== false,
    };
    if (p.id && p.name && isSafeUrl(p.url) && isValidLogo(p.logo)) out.push(p);
  }
  return out.slice(0, MAX_PARTNERS);
}

/** Bildadresse für den Browser. */
export function partnerLogoSrc(p: Pick<Partner, "id" | "logo">) {
  if (!p.logo.startsWith("upload:")) return p.logo;
  return `/api/public/partner-logo/${encodeURIComponent(p.id)}?v=${encodeURIComponent(p.logo.slice(-12))}`;
}

export function partnerHost(url: string) {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}
