/** YouTube-Links für die Playlist des Musik-Bots – ohne Server-Abhängigkeiten (Dashboard + Bot). */

const ID = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be", "www.youtu.be"]);

/** Wandelt einen YouTube-Link in die einheitliche Form https://www.youtube.com/watch?v=<ID> – sonst null. */
export function normalizeYouTubeUrl(input: string): string | null {
  let u: URL;
  try { u = new URL(input.trim()); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.toLowerCase();
  if (!HOSTS.has(host)) return null;
  let id: string | null = null;
  if (host.endsWith("youtu.be")) id = u.pathname.split("/")[1] ?? null;
  else if (u.pathname === "/watch") id = u.searchParams.get("v");
  else {
    const m = u.pathname.match(/^\/(?:shorts|live|embed)\/([^/?#]+)/);
    id = m?.[1] ?? null;
  }
  return id && ID.test(id) ? `https://www.youtube.com/watch?v=${id}` : null;
}

/** Ist dieser Playlist-Eintrag ein (normalisierter) YouTube-Link? */
export const isYouTubeEntry = (entry: string) => entry.startsWith("https://www.youtube.com/watch?v=");
