import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistische Zugriffskontrolle: Ohne Session-Cookie ist keine interne Route erreichbar.
 * Die verbindliche Prüfung (gültige, nicht widerrufene Session + Rechte) erfolgt serverseitig
 * im Data Access Layer jeder Seite/Action/Route.
 */
const PUBLIC_PATHS = ["/", "/bewerben", "/login", "/forgot-password", "/reset-password", "/forbidden"];
const PUBLIC_PREFIXES = ["/api/auth/", "/api/health", "/api/public/"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession =
    request.cookies.has("nexora_session") || request.cookies.has("__Host-nexora_session");

  const isPublic = PUBLIC_PATHS.includes(pathname) || PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));

  if (!isPublic && !hasSession) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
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
  matcher: ["/((?!_next/static|_next/image|brand/|icon.png|apple-icon.png|favicon.ico|robots.txt).*)"],
};
