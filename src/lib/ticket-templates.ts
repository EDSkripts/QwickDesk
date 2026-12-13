/** Platzhalter, die in Ticket-Vorlagen beim Einfügen ersetzt werden. */
export const TEMPLATE_PLACEHOLDERS = [
  { key: "user", label: "Name des Ticket-Erstellers" },
  { key: "ticket", label: "Ticketnummer, z. B. #0012" },
  { key: "kategorie", label: "Kategorie des Tickets" },
  { key: "bearbeiter", label: "Dein Benutzername" },
  { key: "tebex", label: "Hinterlegte Tebex-ID (leer, wenn keine)" },
] as const;

export type TemplateVars = Partial<Record<(typeof TEMPLATE_PLACEHOLDERS)[number]["key"], string | null | undefined>>;

/** Ersetzt {platzhalter} (Groß-/Kleinschreibung egal); unbekannte bleiben unverändert stehen. */
export function fillTemplate(content: string, vars: TemplateVars): string {
  return content.replace(/\{(\w+)\}/g, (all, raw: string) => {
    const key = raw.toLowerCase() as keyof TemplateVars;
    return key in vars ? (vars[key] ?? "") : all;
  });
}

/** Fügt eine Vorlage an den vorhandenen Text an (leeres Feld wird ersetzt). */
export function insertTemplate(current: string, filled: string): string {
  const base = current.replace(/\s+$/, "");
  return base ? `${base}\n\n${filled}` : filled;
}

/** Erlaubte Tebex-IDs: z. B. „tbx-12a34b56c78-d9e0f1“, Benutzername oder E-Mail-ähnliche Kennungen. */
export const TEBEX_ID_RE = /^[A-Za-z0-9._@:+-]{3,100}$/;
