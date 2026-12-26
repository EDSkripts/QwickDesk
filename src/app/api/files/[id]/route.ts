import { NextResponse, type NextRequest } from "next/server";
import { t } from "@/lib/i18n";
import { getCurrentUser, hasPerm } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { readStoredFile } from "@/lib/server/storage";
import { canSeeDocument } from "@/lib/server/documents";
import { canSeeProject } from "@/lib/task-projects";

/** Auslieferung von Anhängen – nur nach Berechtigungsprüfung am zugehörigen Objekt. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: t("Nicht angemeldet") }, { status: 401 });
  const { id } = await params;
  const att = await db.attachment.findUnique({ where: { id }, include: { document: true, task: { select: { id: true, project: { select: { visibility: true, ownerId: true, members: { select: { userId: true } } } } } } } });
  if (!att) return NextResponse.json({ error: t("Nicht gefunden") }, { status: 404 });

  let allowed = false;
  if (att.ticketMessageId) allowed = hasPerm(user, "tickets.view");
  else if (att.taskId) {
    const p = att.task?.project;
    allowed = hasPerm(user, "tasks.view") && (!p || canSeeProject({ visibility: p.visibility, ownerId: p.ownerId, memberIds: p.members.map((m) => m.userId) }, user.id));
  }
  else if (att.document) allowed = canSeeDocument(user, att.document);
  else if (att.applicationId) allowed = hasPerm(user, "applications.view");
  // noch nicht zugeordnete Anhänge (z. B. Entwurf einer Ticketantwort) sieht nur der Hochladende
  else allowed = att.uploadedById === user.id;
  if (!allowed) return NextResponse.json({ error: t("Keine Berechtigung") }, { status: 403 });

  if (!att.storagePath) {
    if (att.externalUrl) return NextResponse.redirect(att.externalUrl);
    return NextResponse.json({ error: t("Datei nicht verfügbar") }, { status: 404 });
  }
  const data = await readStoredFile(att.storagePath);
  const inline = att.mimeType.startsWith("image/") || att.mimeType.startsWith("video/") || att.mimeType.startsWith("audio/") || att.mimeType === "application/pdf";
  const download = req.nextUrl.searchParams.has("download");
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": att.mimeType,
      "Content-Length": String(data.length),
      "Content-Disposition": `${inline && !download ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(att.filename)}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      "Cache-Control": "private, max-age=300",
    },
  });
}
