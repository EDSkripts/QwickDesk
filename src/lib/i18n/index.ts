/**
 * Zweisprachigkeit (Englisch = Standard, Deutsch zum Umstellen).
 *
 * Der deutsche Text im Code ist zugleich der Schlüssel; en.json enthält die englische Fassung.
 *  - t("Text {0}", wert)  → Text in der Sprache des Betrachters (Dashboard) bzw. des Servers (Bot)
 *  - tr(text)             → wie t(), für dynamische Texte (Zod-Meldungen, gespeicherte Bezeichnungen)
 *  - tb(text)             → Text in der Bot-Sprache des Servers (Vorgaben für Discord-Nachrichten)
 *
 * Läuft im Browser und auf dem Server. Auf dem Server liefert ./register Sprache und volles Wörterbuch;
 * im Browser zählt <html lang>, und es wird nur en.client.json geladen (siehe scripts/i18n.mjs).
 */
import clientDict from "./en.client.json";

export type Locale = "en" | "de";
export const LOCALES: { value: Locale; label: string; short: string }[] = [
  { value: "en", label: "English", short: "EN" },
  { value: "de", label: "Deutsch", short: "DE" },
];
export const DEFAULT_LOCALE: Locale = "en";
/** Cookie mit der gewählten Sprache */
export const LANG_COOKIE = "qd_lang";

export const isLocale = (v: unknown): v is Locale => v === "en" || v === "de";

type I18nGlobal = { __qdDict?: Record<string, string>; __qdLocale?: () => Locale; __qdBotLocale?: () => Locale | null };
const g = globalThis as unknown as I18nGlobal;
const client = clientDict as Record<string, string>;

export function getLocale(): Locale {
  if (g.__qdLocale) return g.__qdLocale();
  if (typeof document !== "undefined") return document.documentElement.lang === "de" ? "de" : "en";
  return DEFAULT_LOCALE;
}

/** Sprache der Discord-Texte des aktuellen Servers */
export function getBotLocale(): Locale {
  return g.__qdBotLocale?.() ?? getLocale();
}

export function translate(locale: Locale, text: string, vars: unknown[] = []): string {
  const s = locale === "de" ? text : g.__qdDict?.[text] ?? client[text] ?? text;
  return vars.length ? s.replace(/\{(\d+)\}/g, (m, i) => (Number(i) < vars.length ? String(vars[Number(i)]) : m)) : s;
}

export const t = (text: string, ...vars: unknown[]) => translate(getLocale(), text, vars);
export const tr = <T extends string | null | undefined>(text: T): T => (text ? (translate(getLocale(), text) as T) : text);
export const tb = (text: string, ...vars: unknown[]) => translate(getBotLocale(), text, vars);

/** Für Intl/toLocaleString */
export const intlLocale = () => (getLocale() === "de" ? "de-DE" : "en-GB");
