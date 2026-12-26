/**
 * Gespeicherte Systemtexte (Protokoll, Benachrichtigungen, Statusmeldungen) in der Sprache des Betrachters zeigen.
 * Die Texte liegen fertig ausgefüllt in der Datenbank. Exakte Treffer kommen aus dem Wörterbuch, Texte mit
 * eingesetzten Werten werden über die Vorlage („Ticket {0} geschlossen“) erkannt. Unbekanntes bleibt unverändert.
 * Nur auf dem Server verwenden (volles Wörterbuch).
 */
import en from "./en.json";
import { getLocale } from "./index";

type Rule = { re: RegExp; order: number[]; to: string };
const dict = en as Record<string, string>;
const cache = new Map<string, string>();
let toEn: Rule[] | null = null;
let toDe: { exact: Map<string, string>; rules: Rule[] } | null = null;

function rule(from: string, to: string): Rule | null {
  const literal = from.replace(/\{\d+\}/g, "").replace(/[^\p{L}]/gu, "");
  if (literal.length < 5 || from.length > 400) return null; // zu allgemein bzw. kein Systemtext
  const order: number[] = [];
  const src = from.split(/(\{\d+\})/).map((p) => {
    const m = p.match(/^\{(\d+)\}$/);
    if (!m) return p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    order.push(Number(m[1]));
    return "([\\s\\S]*?)";
  }).join("");
  return { re: new RegExp(`^${src}$`), order, to };
}
const build = (pairs: [string, string][]) =>
  pairs.filter(([a]) => /\{\d+\}/.test(a)).sort((a, b) => b[0].replace(/\{\d+\}/g, "").length - a[0].replace(/\{\d+\}/g, "").length)
    .map(([a, b]) => rule(a, b)).filter((r): r is Rule => !!r);

function lookup(text: string, exact: (s: string) => string | undefined, rules: Rule[]): string {
  const hit = exact(text);
  if (hit !== undefined) return hit;
  for (const r of rules) {
    const m = text.match(r.re);
    if (!m) continue;
    const vals: string[] = [];
    r.order.forEach((n, i) => { vals[n] = exact(m[i + 1]!) ?? m[i + 1]!; });
    return r.to.replace(/\{(\d+)\}/g, (x, n) => vals[Number(n)] ?? x);
  }
  return text;
}

export function trs<T extends string | null | undefined>(text: T): T {
  if (!text || text.length > 1000) return text;
  const l = getLocale();
  const id = `${l}:${text}`;
  const known = cache.get(id);
  if (known !== undefined) return known as T;
  let out: string;
  if (l === "en") out = lookup(text, (s) => dict[s], (toEn ??= build(Object.entries(dict))));
  else {
    toDe ??= { exact: new Map(Object.entries(dict).map(([d, e]) => [e, d])), rules: build(Object.entries(dict).map(([d, e]) => [e, d])) };
    // Deutscher Text ist selbst Schlüssel → unverändert lassen
    const de = toDe;
    out = dict[text] !== undefined ? text : lookup(text, (s) => (dict[s] !== undefined ? s : de.exact.get(s)), de.rules);
  }
  if (cache.size > 3000) cache.clear();
  cache.set(id, out);
  return out as T;
}
