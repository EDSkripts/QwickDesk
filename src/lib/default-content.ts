/**
 * Grunddaten neuer Server (Ticketkategorien, Bewerbungspositionen, Fragen, Dokumentkategorien, Panel-Texte).
 * Deutsch ist die Vorlage, die englische Fassung steht im Wörterbuch. Genutzt vom Seed (Sprache des Servers)
 * und beim Umstellen der Bot-Sprache: unveränderte Standardtexte wechseln mit, eigene Texte bleiben.
 */
export const TICKET_CATEGORIES = [
  { key: "general", label: "Allgemeiner Support", emoji: "💬", description: "Allgemeine Fragen und Anliegen", maxOpen: 30,
    panelText: "Du hast eine Frage oder brauchst Hilfe?\nÖffne hier ein Ticket und wir helfen dir so schnell wie möglich weiter." },
  { key: "technical", label: "Technischer Support", emoji: "🛠️", description: "Technische Probleme und Fehler", maxOpen: 20,
    panelText: "Du hast ein Problem mit einem unserer Mods oder Skripte?\nBeschreibe den Fehler möglichst genau – gerne mit Screenshots." },
  { key: "complaint", label: "Beschwerden", emoji: "⚠️", description: "Beschwerden über Spieler oder Teammitglieder", maxOpen: 10,
    panelText: "Du möchtest dich über einen Spieler oder ein Teammitglied beschweren?\nAlle Beschwerden werden vertraulich behandelt." },
  { key: "question", label: "Fragen", emoji: "❓", description: "Kurze Fragen an das Team", maxOpen: 0, panelText: null },
  { key: "team", label: "Team-Angelegenheiten", emoji: "👥", description: "Interne Team-Themen", maxOpen: 0, panelText: null },
  { key: "partnership", label: "Partnerschaften", emoji: "🤝", description: "Anfragen zu Partnerschaften", maxOpen: 5,
    panelText: "Du möchtest eine Partnerschaft mit uns eingehen?\nStell dich und dein Projekt vor – wir melden uns bei dir!" },
  { key: "other", label: "Sonstiges", emoji: "📁", description: "Alles andere", maxOpen: 0, panelText: null },
];

export const POSITIONS = [
  { key: "supporter", name: "Supporter", description: "Unterstützung der Community im Support" },
  { key: "moderator", name: "Moderator", description: "Moderation von Discord und Community" },
  { key: "developer", name: "Developer", description: "Entwicklung von Skripten und Systemen" },
  { key: "designer", name: "Designer", description: "Grafik, Medien und Design" },
  { key: "management", name: "Management", description: "Organisation und Teamführung" },
  { key: "other", name: "Sonstige Position", description: "Initiativbewerbung" },
];

export const QUESTIONS: { label: string; type: "SHORT_TEXT" | "LONG_TEXT" | "NUMBER"; placeholder?: string; maxLength?: number }[] = [
  { label: "Wie heißt du?", type: "SHORT_TEXT", placeholder: "Vorname", maxLength: 80 },
  { label: "Wie alt bist du?", type: "NUMBER", maxLength: 3 },
  { label: "Welche Erfahrungen hast du?", type: "LONG_TEXT", maxLength: 1500 },
  { label: "Warum möchtest du Teil des Teams werden?", type: "LONG_TEXT", maxLength: 1500 },
  { label: "Wie viel Zeit kannst du investieren?", type: "SHORT_TEXT", placeholder: "z. B. 10 Stunden pro Woche", maxLength: 120 },
  { label: "Warum sollten wir dich auswählen?", type: "LONG_TEXT", maxLength: 1500 },
];

export const DOC_CATEGORIES = ["Richtlinien", "Teamregeln", "Anleitungen", "Vorlagen", "Sonstiges"];

/** Standardtexte des Ticket-Panels (Spalten in DiscordSettings) */
export const PANEL_TEXTS = {
  panelTitle: "Support & Anliegen",
  panelDescription: "Wähle unten eine Kategorie aus, um ein privates Ticket mit unserem Team zu eröffnen.",
  panelRules: "Tickets nur für ernstgemeinte Anfragen öffnen\nDoppelte Tickets werden ohne Rückmeldung geschlossen\nUnser Team meldet sich so schnell wie möglich",
  panelSignature: "— Dein Support-Team 🚀",
  panelLoadText: "Hier siehst du die aktuelle Auslastung unserer Tickets. Bei hoher Auslastung kann es zu längeren Bearbeitungszeiten kommen. Ein Ticket kannst du trotzdem jederzeit eröffnen.",
  supportOutsideText: "Wir sind gerade außerhalb unserer Supportzeiten. Dein Ticket wird bearbeitet, sobald das Team wieder da ist.",
} as const;
