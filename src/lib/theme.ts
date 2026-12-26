import { z } from "zod";
import { t as tt } from "@/lib/i18n";

/** Persönlicher Farbverlauf (Akzent) fürs Dashboard */
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Ungültige Farbe");
export const themeSchema = z.object({
  from: hex,
  to: hex,
  angle: z.coerce.number().int().min(0).max(360),
});
export type Theme = z.infer<typeof themeSchema>;

export const DEFAULT_THEME: Theme = { from: "#ffffff", to: "#bdbdbd", angle: 135 };

export const THEME_PRESETS: { name: string; theme: Theme }[] = [
  { get name() { return tt("Weiß"); }, theme: DEFAULT_THEME },
  { get name() { return tt("Silber"); }, theme: { from: "#f5f5f7", to: "#7c7c86", angle: 135 } },
  { get name() { return tt("Eis"); }, theme: { from: "#e0f2fe", to: "#818cf8", angle: 135 } },
  { name: "Aurora", theme: { from: "#5eead4", to: "#a78bfa", angle: 135 } },
  { name: "Neon", theme: { from: "#22d3ee", to: "#e879f9", angle: 120 } },
  { get name() { return tt("Smaragd"); }, theme: { from: "#6ee7b7", to: "#22c55e", angle: 135 } },
  { get name() { return tt("Rosé"); }, theme: { from: "#fbcfe8", to: "#c084fc", angle: 135 } },
  { get name() { return tt("Ozean"); }, theme: { from: "#38bdf8", to: "#1d4ed8", angle: 150 } },
  { get name() { return tt("Glut"); }, theme: { from: "#fda4af", to: "#e11d48", angle: 135 } },
];

export function parseTheme(v: unknown): Theme {
  const r = themeSchema.safeParse(v);
  return r.success ? { ...r.data, from: r.data.from.toLowerCase(), to: r.data.to.toLowerCase() } : DEFAULT_THEME;
}

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h: string) => {
  const [r, g, b] = rgb(h).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** Schwarz oder Weiß, je nachdem was auf dem Verlauf besser lesbar ist (Kontrast nach WCAG) */
export function readableOn(t: Theme): "#000000" | "#ffffff" {
  const l = (lum(t.from) + lum(t.to)) / 2;
  return (l + 0.05) / 0.05 >= 1.05 / (l + 0.05) ? "#000000" : "#ffffff";
}

/** CSS-Variablen für <html style=…> */
export function themeVars(t: Theme): Record<string, string> {
  const [r, g, b] = rgb(t.from);
  const [r2, g2, b2] = rgb(t.to);
  return {
    "--accent-from": t.from,
    "--accent-to": t.to,
    "--accent-angle": `${t.angle}deg`,
    "--accent-fg": readableOn(t),
    "--accent-glow": `${r} ${g} ${b}`,
    "--accent-glow-2": `${r2} ${g2} ${b2}`,
  };
}
