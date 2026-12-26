import { NextResponse, type NextRequest } from "next/server";
import { t } from "@/lib/i18n";
import { getCurrentUser, hasPerm, ticketActorOf } from "@/lib/auth/dal";
import { recordEvent } from "@/lib/server/events";
import { TicketError, buildTranscript } from "@/lib/services/tickets";
import { ticketNo } from "@/lib/format";

/** HTML-Transcript eines Tickets herunterladen (ohne interne Notizen). */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: t("Nicht angemeldet") }, { status: 401 });
  if (!hasPerm(user, "tickets.view")) return NextResponse.json({ error: t("Keine Berechtigung") }, { status: 403 });
  const { id } = await params;
  try {
    const { html, filename, ticket } = await buildTranscript(id);
    await recordEvent({
      type: "ticket_transcript", category: "tickets", module: "Tickets", actor: ticketActorOf(user), source: "WEB", report: false,
      summary: t("Transcript für {0} heruntergeladen", ticketNo(ticket.number)), audit: { action: "transcript", entityType: "Ticket", entityId: ticket.id },
    });
    return new NextResponse(html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    if (e instanceof TicketError) return NextResponse.json({ error: e.message }, { status: 404 });
    throw e;
  }
}
