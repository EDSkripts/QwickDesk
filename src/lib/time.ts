/**
 * Aktueller Zeitpunkt für Server Components.
 * Alle Seiten werden pro Anfrage gerendert (cacheComponents: false), daher ist die Uhrzeit hier ein
 * bewusster Request-Wert – als Funktion gekapselt, damit die React-Compiler-Reinheitsregel greift.
 */
export const nowMs = () => Date.now();
export const daysAgo = (days: number) => new Date(nowMs() - days * 86_400_000);
