/**
 * Robuste Namensauflösung für Bot, Musik-Bot, Worker und Web-Server.
 *
 * Hintergrund: Vom VPS aus gehen zeitweise DNS-Anfragen verloren (EAI_AGAIN) – unabhängig vom
 * DNS-Server. Discord-Aufrufe scheitern dann, obwohl die Verbindung sonst steht.
 * Lösung: dns.lookup wird einmal pro Prozess umhüllt –
 *   1. bei vorübergehenden Fehlern bis zu 4 Versuche mit kurzer Pause,
 *   2. zuletzt erfolgreiche Antworten werden 10 Minuten gemerkt und bis zu 24 h als Rückfall genutzt.
 * net/https/fetch (auch discord.js) gehen alle über dns.lookup und profitieren automatisch.
 */
import dns from "node:dns";

type Cb = (err: NodeJS.ErrnoException | null, address?: string | dns.LookupAddress[], family?: number) => void;
const TRANSIENT = new Set(["EAI_AGAIN", "ETIMEOUT", "ESERVFAIL", "ECONNREFUSED"]);
const FRESH_MS = 10 * 60_000;
const STALE_MS = 24 * 3_600_000;
const DELAYS = [200, 500, 1_000];

const FLAG = Symbol.for("nexora.dnsResilience");

export function installDnsResilience() {
  const g = globalThis as Record<symbol, unknown>;
  if (g[FLAG]) return;
  g[FLAG] = true;
  const original = dns.lookup.bind(dns) as (host: string, opts: dns.LookupOptions, cb: Cb) => void;
  const cache = new Map<string, { at: number; address: string | dns.LookupAddress[]; family?: number }>();

  const patched = (hostname: string, a?: unknown, b?: unknown) => {
    const cb = (typeof a === "function" ? a : b) as Cb;
    const opts: dns.LookupOptions = typeof a === "number" ? { family: a } : typeof a === "object" && a ? (a as dns.LookupOptions) : {};
    const key = `${hostname}|${opts.family ?? 0}|${opts.all ? 1 : 0}|${opts.hints ?? 0}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < FRESH_MS) return void process.nextTick(() => cb(null, hit.address, hit.family));
    const attempt = (n: number) => {
      original(hostname, opts, (err, address, family) => {
        if (!err && address) {
          cache.set(key, { at: Date.now(), address, family });
          return cb(null, address, family);
        }
        if (err && TRANSIENT.has(err.code ?? "") && n < DELAYS.length) return void setTimeout(() => attempt(n + 1), DELAYS[n]);
        if (hit && Date.now() - hit.at < STALE_MS) return cb(null, hit.address, hit.family); // letzte bekannte Adresse
        cb(err, address, family);
      });
    };
    attempt(0);
  };
  (dns as unknown as { lookup: unknown }).lookup = patched;
}
