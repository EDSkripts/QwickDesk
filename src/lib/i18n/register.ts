/**
 * Server-Seite der Zweisprachigkeit: volles Wörterbuch und Sprache der laufenden Anfrage bzw. des Bot-Prozesses.
 * Wird von lib/server/db.ts und dem Root-Layout geladen und ist damit in Web, Bot, Worker und Musik-Bot aktiv.
 */
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external";
import en from "./en.json";
import { DEFAULT_LOCALE, LANG_COOKIE, isLocale, type Locale } from "./index";

const g = globalThis as unknown as {
  __qdDict?: Record<string, string>;
  __qdLocale?: () => Locale;
  __qdBotLocale?: () => Locale | null;
  __qdProcessLocale?: Locale;
  __qdBotMarks?: WeakMap<object, Locale>;
};
const marks = (g.__qdBotMarks ??= new WeakMap());

function store() {
  try {
    return workUnitAsyncStorage.getStore() as { cookies?: { get?: (n: string) => { value: string } | undefined } } | undefined;
  } catch {
    return undefined;
  }
}

/** Sprache laut Cookie der laufenden Anfrage; ohne Cookie Englisch. */
function requestLocale(): Locale | null {
  const s = store();
  if (!s) return null;
  const v = typeof s.cookies?.get === "function" ? s.cookies.get(LANG_COOKIE)?.value : undefined;
  return isLocale(v) ? v : DEFAULT_LOCALE;
}

g.__qdDict = en;
g.__qdLocale ??= () => requestLocale() ?? g.__qdProcessLocale ?? DEFAULT_LOCALE;
g.__qdBotLocale ??= () => {
  const s = store();
  return (s && marks.get(s)) ?? g.__qdProcessLocale ?? null;
};

/** Bot, Worker und Musik-Bot: Sprache des Servers für den ganzen Prozess. */
export function setProcessLocale(v: unknown) {
  g.__qdProcessLocale = isLocale(v) ? v : DEFAULT_LOCALE;
}

/** Dashboard: Bot-Sprache des gerade verwalteten Servers für die laufende Anfrage merken. */
export function markBotLocale(v: unknown) {
  const s = store();
  if (s && isLocale(v)) marks.set(s, v);
}
