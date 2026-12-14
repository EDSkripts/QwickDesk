/** Radio-Sender für den Musik-Bot – radio.de-Seiten oder direkte Stream-Adressen (Dashboard + Bot). */

/** Beispielsender, der im Dashboard vorgeschlagen und voreingestellt ist. */
export const EXAMPLE_STATION = "https://www.radio.de/s/sunshine-live";

const RADIO_HOSTS = ["radio.de", "radio.at", "radio.net", "radio.fr", "radio.it", "radio.es", "radio.pt", "radio.dk", "radio.se", "radio.pl"];
const STATION_ID = /^[a-z0-9][a-z0-9-]{0,99}$/i;

/** Sender-ID einer radio.de-Seite (z. B. „sunshine-live“) – sonst null. */
export function radioDeStationId(input: string): string | null {
  let u: URL;
  try { u = new URL(input.trim()); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  if (!RADIO_HOSTS.includes(host)) return null;
  const m = u.pathname.match(/^\/s\/([^/?#]+)\/?$/);
  return m && STATION_ID.test(m[1]) ? m[1].toLowerCase() : null;
}

/**
 * Einheitliche Form eines Senders: radio.de-Seiten → https://www.radio.de/s/<id>,
 * direkte Streams (http/https, kein YouTube) bleiben, wie sie sind. Sonst null.
 */
export function normalizeStationUrl(input: string): string | null {
  const id = radioDeStationId(input);
  if (id) return `https://www.radio.de/s/${id}`;
  let u: URL;
  try { u = new URL(input.trim()); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (/(^|\.)(youtube\.com|youtu\.be)$/i.test(u.hostname)) return null;
  if (RADIO_HOSTS.includes(u.hostname.toLowerCase().replace(/^www\./, ""))) return null; // radio.de-Seite ohne Sender
  const s = u.toString();
  return s.length <= 300 ? s : null;
}
