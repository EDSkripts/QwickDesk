/*
 * Service Worker – QwickDesk (PWA + Android/iOS-WebView)
 *
 * Datenschutz: Personenbezogene Seiten und API-Antworten werden NICHT zwischengespeichert.
 * Gecacht werden nur unveränderliche Build-Dateien (/_next/static), Logos/Symbole und die
 * Offline-Seite. Bei fehlender Verbindung zeigt eine Seitennavigation die Offline-Seite;
 * Aktionen innerhalb der geöffneten App wartet Next.js ab und sendet sie später (useOffline).
 */
const VERSION = "qwickdesk-v3";
const STATIC_CACHE = `${VERSION}-static`;
const OFFLINE_URL = "/offline.html";
const PRECACHE = [OFFLINE_URL, "/app/icon-192.png", "/app/icon-512.png", "/brand/qwickdesk-zeichen.png"];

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

// ───────────── Push-Benachrichtigungen (Web-Push / VAPID) ─────────────
// Payload: { id, title, body, link } – nur Titel/Kurztext, keine weiteren Daten.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: event.data ? event.data.text() : "" };
  }
  const title = data.title || "QwickDesk";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/app/icon-192.png",
      badge: "/app/icon-192.png",
      // renotify nur zusammen mit tag (sonst wirft showNotification einen Fehler)
      ...(data.id ? { tag: data.id, renotify: true } : {}),
      silent: false,
      data: { link: data.link || "/notifications" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.link || "/notifications", self.location.origin);
  if (target.origin !== self.location.origin) return; // nur eigene Seiten öffnen
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (new URL(c.url).origin === self.location.origin && "focus" in c) {
          c.navigate(target.href).catch(() => {});
          return c.focus();
        }
      }
      return self.clients.openWindow(target.href);
    }),
  );
});
