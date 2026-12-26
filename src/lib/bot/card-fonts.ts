/** Schriften der Willkommenskarte (ohne sharp, damit auch im Browser nutzbar). Im Docker-Image: ttf-dejavu. */
import { t } from "@/lib/i18n";
export const CARD_FONTS = {
  sans: { get label() { return t("Serifenlos (Standard)"); }, family: "'DejaVu Sans', 'Segoe UI', Arial, sans-serif" },
  serif: { get label() { return t("Mit Serifen"); }, family: "'DejaVu Serif', Georgia, 'Times New Roman', serif" },
  mono: { get label() { return t("Schreibmaschine"); }, family: "'DejaVu Sans Mono', Consolas, 'Courier New', monospace" },
} as const;
