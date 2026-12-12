/** Schriften der Willkommenskarte (ohne sharp, damit auch im Browser nutzbar). Im Docker-Image: ttf-dejavu. */
export const CARD_FONTS = {
  sans: { label: "Serifenlos (Standard)", family: "'DejaVu Sans', 'Segoe UI', Arial, sans-serif" },
  serif: { label: "Mit Serifen", family: "'DejaVu Serif', Georgia, 'Times New Roman', serif" },
  mono: { label: "Schreibmaschine", family: "'DejaVu Sans Mono', Consolas, 'Courier New', monospace" },
} as const;
