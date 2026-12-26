import { NextResponse, type NextRequest } from "next/server";
import { t as tt } from "@/lib/i18n";
import { canSeeProject } from "@/lib/task-projects";
import { getCurrentUser, hasPerm, type CurrentUser } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { rateLimit } from "@/lib/server/rate-limit";
import { storeFile, UploadError } from "@/lib/server/storage";
import { recordEvent } from "@/lib/server/events";

/**
 * Datei-Upload für Aufgaben, Dokumente und Ticket-Antworten.
 * Prüft Origin (CSRF), Session, Berechtigung am Zielobjekt, Rate Limit und Dateiinhalt.
 */
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || new URL(origin).host !== host) return NextResponse.json({ error: tt("Ungültige Herkunft") }, { status: 403 });

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: tt("Nicht angemeldet") }, { status: 401 });
  const rl = await rateLimit(`upload:${user.id}`, 30, 600);
  if (!rl.ok) return NextResponse.json({ error: tt("Zu viele Uploads – bitte später erneut versuchen.") }, { status: 429 });

  const form = await req.formData();
  const file = form.get("file");
  const target = String(form.get("target") ?? "");
  const targetId = String(form.get("targetId") ?? "");
  if (!(file instanceof File)) return NextResponse.json({ error: tt("Keine Datei") }, { status: 400 });

  const allowed = await canAttach(user, target, targetId);
  if (!allowed) return NextResponse.json({ error: tt("Keine Berechtigung") }, { status: 403 });

  try {
    const stored = await storeFile(file);
    const att = await db.attachment.create({
      data: {
        ...stored,
        uploadedById: user.id,
        ...(target === "task" ? { taskId: targetId } : {}),
        ...(target === "document" ? { documentId: targetId } : {}),
      },
    });
    await recordEvent({
      type: "file_uploaded", category: "communication", module: target === "task" ? "Aufgaben" : target === "ticket" ? "Tickets" : "Dokumente", actor: { id: user.id, label: user.displayName }, source: "WEB",
      summary: tt("Datei „{0}“ hochgeladen", stored.filename), report: false,
      audit: { action: "upload", entityType: "Attachment", entityId: att.id, newValue: { filename: stored.filename, size: stored.size, target, targetId } },
    });
    return NextResponse.json({ id: att.id, filename: att.filename, size: att.size, mimeType: att.mimeType });
  } catch (e) {
    if (e instanceof UploadError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}

async function canAttach(user: CurrentUser, target: string, id: string) {
  if (target === "task") {
    const t = await db.task.findUnique({ where: { id }, select: { creatorId: true, assigneeId: true, project: { select: { visibility: true, ownerId: true, members: { select: { userId: true } } } } } });
    if (!t) return false;
    const p = t.project;
    if (p && !canSeeProject({ visibility: p.visibility, ownerId: p.ownerId, memberIds: p.members.map((m) => m.userId) }, user.id)) return false;
    // in privaten/geteilten Projekten dürfen alle Mitglieder anhängen
    return hasPerm(user, "tasks.manage") || (hasPerm(user, "tasks.view") && (t.creatorId === user.id || t.assigneeId === user.id || (!!p && p.visibility !== "TEAM")));
  }
  if (target === "ticket") {
    // Anhang wird beim Absenden der Antwort der Nachricht zugeordnet
    const t = await db.ticket.findUnique({ where: { id }, select: { status: true } });
    return !!t && t.status !== "ARCHIVED" && hasPerm(user, "tickets.reply");
  }
  if (target === "document") {
    return hasPerm(user, "documents.manage") && !!(await db.document.findUnique({ where: { id }, select: { id: true } }));
  }
  return false;
}
