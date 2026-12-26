import { NextResponse, type NextRequest } from "next/server";
import { t } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth/dal";
import { currentVersion, readVersion, subscribe } from "@/lib/server/live";

export const dynamic = "force-dynamic";

/** Eine Verbindung lebt höchstens so lange; danach baut EventSource sie selbst neu auf (Proxy-Timeouts, Session-Prüfung). */
const MAX_STREAM_MS = 55_000;
const HEARTBEAT_MS = 15_000;

/**
 * Echtzeit-Signal für Web, PWA, Android-/iOS- und Desktop-App.
 *  - Standard: Server-Sent Events (`event: version`), sobald sich Daten ändern
 *  - `?once=1`: JSON `{ version }` für Clients/Proxys ohne SSE (Fallback-Polling)
 * Überträgt keine Inhalte, nur eine Versionskennung – nur für angemeldete Benutzer.
 */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: t("Nicht angemeldet") }, { status: 401 });

  if (req.nextUrl.searchParams.has("once")) {
    const version = currentVersion() || (await readVersion());
    return NextResponse.json({ version }, { headers: { "Cache-Control": "no-store" } });
  }

  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };
      const unsubscribe = subscribe((v) => send(`event: version\ndata: ${v}\n\n`));
      const heartbeat = setInterval(() => send(`: ping\n\n`), HEARTBEAT_MS);
      const lifetime = setTimeout(() => cleanup(), MAX_STREAM_MS);
      cleanup = () => {
        if (closed) return;
        closed = true;
        unsubscribe();
        clearInterval(heartbeat);
        clearTimeout(lifetime);
        try {
          controller.close();
        } catch {
          /* bereits geschlossen */
        }
      };
      req.signal.addEventListener("abort", () => cleanup());
      // Wiederverbindung nach 1 s; aktuelle Version sofort senden (falls schon bekannt)
      send(`retry: 1000\n\n`);
      const v = currentVersion();
      if (v) send(`event: version\ndata: ${v}\n\n`);
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      Connection: "keep-alive",
      // nginx/Plesk: Antwort nicht puffern, sonst kommen Ereignisse verzögert an
      "X-Accel-Buffering": "no",
    },
  });
}
