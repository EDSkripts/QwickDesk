/*
 * Service Worker – Maavim Modding Team (PWA + Android/iOS-WebView)
 *
 * Datenschutz: Personenbezogene Seiten und API-Antworten werden NICHT zwischengespeichert.
 * Gecacht werden nur unveränderliche Build-Dateien (/_next/static), Logos/Symbole und die
 * Offline-Seite. Bei fehlender Verbindung zeigt eine Seitennavigation die Offline-Seite;
 * Aktionen innerhalb der geöffneten App wartet Next.js ab und sendet sie später (useOffline).
 */
const VERSION = "nexora-v1";
const STATIC_CACHE = `${VERSION}-static`;
const OFFLINE_URL = "/offline.html";
const PRECACHE = [OFFLINE_URL, "/app/icon-192.png", "/app/icon-512.png", "/brand/mm-logo.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((c) => c.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isStatic = (url) =>
  url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/brand/") || url.pathname.startsWith("/app/");

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return; // Server Actions/Uploads nie anfassen
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // Live-Stream, Dateien, Auth: immer direkt

  // Unveränderliche Build-Dateien: Cache zuerst
  if (isStatic(url)) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(STATIC_CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // Seitenaufrufe: immer Netz; ohne Netz die Offline-Seite
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)));
  }
});
