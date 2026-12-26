import { NextResponse, type NextRequest } from "next/server";
import { LANG_COOKIE } from "@/lib/i18n";

/**
 * Optimistische Zugriffskontrolle: Ohne Session-Cookie ist keine interne Route erreichbar.
 * Die verbindliche Prüfung (gültige, nicht widerrufene Session + Rechte) erfolgt serverseitig
 * im Data Access Layer jeder Seite/Action/Route.
 */
const PUBLIC_PATHS = ["/", "/bewerben", "/login", "/register", "/status", "/partner", "/forgot-password", "/reset-password", "/forbidden", "/install"];
// /api/app-downloads/: Routen prüfen Session bzw. Installations-Link (QR-Code) selbst
const PUBLIC_PREFIXES = ["/api/auth/", "/api/health", "/api/public/", "/api/app-downloads/"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession =
    request.cookies.has("nexora_session") || request.cookies.has("__Host-nexora_session");

  const isPublic = PUBLIC_PATHS.includes(pathname) || PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));

  if (!isPublic && !hasSession) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: request.cookies.get(LANG_COOKIE)?.value === "de" ? "Nicht angemeldet" : "Not signed in" }, { status: 401 });
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  const res = NextResponse.next();
  // Sicherheits-Header für alle Antworten
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  return res;
}

export const config = {
  // PWA-Dateien (Manifest, Service Worker, Offline-Seite, Symbole) sind öffentlich und enthalten keine Daten.
  // /api/app-downloads/upload läuft am Proxy vorbei, damit große App-Pakete nicht an dessen Body-Limit scheitern
  // (die Route prüft Session, Recht und Herkunft selbst).
  matcher: ["/((?!_next/static|_next/image|brand/|app/|sw.js|offline.html|manifest.webmanifest|api/app-downloads/upload|icon.png|apple-icon.png|opengraph-image|twitter-image|favicon.ico|robots.txt).*)"],
};
