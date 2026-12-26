/**
 * Ticket-Panel im Discord-„Components V2“-Format (Container, Abschnitte, Trenner, Bildergalerie).
 * Liefert rohe API-Objekte – genutzt vom Bot (echtes Panel mit Auswahlmenü) und von der
 * Webhook-Vorschau (ohne interaktive Elemente). Keine discord.js-Abhängigkeit.
 */
import { fillTemplate } from "./modules";
import { t as tt } from "@/lib/i18n";
import { scheduleLines, supportStatus, type SupportHoursSettings } from "../support-hours";

export const IS_COMPONENTS_V2 = 1 << 15;
const T = { ActionRow: 1, StringSelect: 3, Section: 9, TextDisplay: 10, Thumbnail: 11, MediaGallery: 12, Separator: 14, Container: 17 } as const;

export type PanelSettings = SupportHoursSettings & {
  panelTitle: string;
  panelDescription: string;
  panelColor: string;
  panelRules: string;
  panelSignature: string;
  panelShowLoad: boolean;
  panelLoadText: string;
  panelShowLogo: boolean;
};
export type PanelCategory = { id: string; label: string; emoji: string | null; description: string | null; panelText: string | null; maxOpen: number; blockWhenFull: boolean; open: number };

export const LOGO_FILE = "logo.png";
export const BANNER_FILE = "banner.png";

export function loadIndicator(open: number, max: number) {
  const pct = max > 0 ? Math.round((open / max) * 100) : 0;
  const icon = pct >= 100 ? "🔴" : pct >= 80 ? "🟠" : pct >= 50 ? "🟡" : "🟢";
  const label = pct >= 100 ? tt("Voll") : pct >= 80 ? tt("Stark ausgelastet") : pct >= 50 ? tt("Ausgelastet") : tt("Verfügbar");
  const filled = Math.min(10, Math.round(pct / 10));
  const bar = "▰".repeat(filled) + "▱".repeat(10 - filled);
  return { pct, icon, label, bar };
}

const text = (content: string) => ({ type: T.TextDisplay, content });
const sep = (divider = true, spacing: 1 | 2 = 1) => ({ type: T.Separator, divider, spacing });
const TEXT_LIMIT = 3950; // Discord erlaubt 4000 Zeichen Text pro Nachricht – etwas Puffer
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

export function buildTicketPanel(
  s: PanelSettings,
  categories: PanelCategory[],
  opts: { serverName: string; interactive: boolean; hasBanner: boolean; updatedAt?: Date; now?: Date },
) {
  const color = parseInt((s.panelColor || "#3f90ff").slice(1), 16);
  const vars = { server: opts.serverName };
  const header = text(`# ${clip(s.panelTitle, 100)}\n${clip(fillTemplate(s.panelDescription, vars), 600)}`);
  const inner: unknown[] = [
    s.panelShowLogo
      ? { type: T.Section, components: [header], accessory: { type: T.Thumbnail, media: { url: `attachment://${LOGO_FILE}` }, description: "Logo" } }
      : header,
    sep(true, 2),
  ];

  // Feste Textteile zuerst – die Kategorien teilen sich das restliche Budget (Discord: max. 4000 Zeichen gesamt)
  const rules = s.panelRules.split("\n").map((l) => l.trim()).filter(Boolean);
  const rulesText = rules.length || s.panelSignature.trim()
    ? [
        rules.length ? tt("**⚠️ Bitte beachte:**\n{0}", rules.slice(0, 8).map((r) => `> ${clip(r, 150)}`).join("\n")) : "",
        s.panelSignature.trim() ? clip(fillTemplate(s.panelSignature.trim(), vars), 200) : "",
      ].filter(Boolean).join("\n\n")
    : "";
  const sup = supportStatus(s, opts.now);
  const hoursText = sup
    ? clip([
        "### 🕒 Supportzeiten",
        sup.open ? tt("🟢 **Jetzt erreichbar**") : tt("🔴 **Gerade nicht erreichbar**{0}", sup.next ? tt(" · wieder {0}", sup.next) : ""),
        ...scheduleLines(sup.days).map((l) => `> ${l}`),
        !sup.open && sup.mode === "block" ? tt("-# Außerhalb der Supportzeiten können keine neuen Tickets eröffnet werden.") : "",
        tt("-# Zeiten in deutscher Zeit (Europe/Berlin)"),
      ].filter(Boolean).join("\n"), 700)
    : "";
  const withCapacity = categories.filter((c) => c.maxOpen > 0);
  const loadText = s.panelShowLoad && withCapacity.length
    ? clip([
        "### 📊 Ticket-Auslastung",
        clip(s.panelLoadText, 300),
        "",
        ...withCapacity.map((c) => {
          const l = loadIndicator(c.open, c.maxOpen);
          return `${l.icon} **${clip(c.label.toUpperCase(), 40)}** · ${l.label} \`${c.open}/${c.maxOpen}\` ${l.bar} ${l.pct} %${c.blockWhenFull && l.pct >= 100 ? tt(" · _keine neuen Tickets_") : ""}`;
        }),
      ].join("\n"), 1200)
    : "";
  const footer = opts.updatedAt ? tt("-# Zuletzt aktualisiert <t:{0}:R>", Math.floor(opts.updatedAt.getTime() / 1000)) : "";
  const hint = opts.interactive ? "" : tt("-# ▾ Im echten Panel wählen User hier über ein Auswahlmenü ihre Kategorie.");
  const used = [header.content, rulesText, hoursText, loadText, footer, hint].reduce((n, t) => n + t.length, 0);
  const budget = Math.max(400, TEXT_LIMIT - used);

  // Kategorien – bei vielen Einträgen zusammengefasst, um das Komponentenlimit (40) einzuhalten
  const titles = categories.map((c, i) => `### ${c.emoji ? `${c.emoji} ` : ""}${i + 1} | ${clip(c.label.toUpperCase(), 60)}`);
  const bodies = categories.map((c) => c.panelText?.trim() || c.description?.trim() || "");
  const fixed = titles.reduce((n, t) => n + t.length + 3, 0);
  const perBody = categories.length ? Math.max(30, Math.floor((budget - fixed) / categories.length)) : 0;
  const blocks = titles.map((t, i) => (bodies[i] ? `${t}\n${clip(bodies[i], Math.min(350, perBody))}` : t));
  if (categories.length <= 8) blocks.forEach((b, i) => { inner.push(text(b)); if (i < blocks.length - 1) inner.push(sep(true, 1)); });
  else inner.push(text(clip(blocks.join("\n\n"), budget)));

  if (hoursText) { inner.push(sep(true, 2)); inner.push(text(hoursText)); }
  if (rulesText) { inner.push(sep(true, 2)); inner.push(text(rulesText)); }
  if (loadText) { inner.push(sep(true, 2)); inner.push(text(loadText)); }

  if (opts.hasBanner) inner.push({ type: T.MediaGallery, items: [{ media: { url: `attachment://${BANNER_FILE}` } }] });

  if (opts.interactive && categories.length) {
    inner.push({
      type: T.ActionRow,
      components: [{
        type: T.StringSelect,
        custom_id: "ticket:open",
        placeholder: tt("🎫 Wähle eine Kategorie, um ein Ticket zu eröffnen …"),
        options: categories.slice(0, 25).map((c) => {
          const l = c.maxOpen > 0 ? loadIndicator(c.open, c.maxOpen) : null;
          return {
            label: clip(c.label, 100),
            value: c.id,
            description: clip(l ? `${l.label} (${c.open}/${c.maxOpen})${c.description ? ` · ${c.description}` : ""}` : c.description || tt("Ticket eröffnen"), 100),
            ...(c.emoji ? { emoji: parseEmoji(c.emoji) } : {}),
          };
        }),
      }],
    });
  } else if (hint) {
    inner.push(text(hint));
  }
  if (footer) inner.push(text(footer));

  return { flags: IS_COMPONENTS_V2, components: [{ type: T.Container, accent_color: color, components: inner }] };
}

/** Unicode-Emoji oder Custom-Emoji (<:name:id> / <a:name:id>) für Auswahlmenüs. */
export function parseEmoji(e: string) {
  const m = e.match(/^<(a?):(\w+):(\d+)>$/);
  return m ? { id: m[3], name: m[2], animated: m[1] === "a" } : { name: e };
}
