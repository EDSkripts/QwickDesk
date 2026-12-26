/**
 * Öffentliche Bewerbung – gemeinsame Logik für /bewerben (Server-Actions)
 * und die eigenständige Bewerbungsseite (JSON-Schnittstelle /api/public/apply).
 */
import "server-only";
import { t } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { rateLimit } from "@/lib/server/rate-limit";
import { getSetting } from "@/lib/server/settings";
import { ApplicationError, questionsFor, submitApplication } from "@/lib/services/applications";
import { DiscordCheckUnavailable, fetchGuildMember } from "@/lib/server/discord-member";
import { applicationNo } from "@/lib/format";
import { checkApplyFiles, publicApplicationSchema, requirementLines, statusLookupSchema } from "@/lib/public-application";
import { deleteStoredFile, storeFile, UploadError } from "@/lib/server/storage";

const OPEN = ["NEW", "IN_REVIEW", "INTERVIEW", "ON_HOLD"] as const;
/** Alle Kriterien-Zeilen inkl. „# Überschriften“ – die Seiten teilen sie mit requirementSections() in Abschnitte. */
export const reqList = (s: string | null) => requirementLines(s);

/** Aktive Positionen mit Kriterien und Fragen – keine internen Daten. */
export async function publicPositions() {
  const [positions, privacy] = await Promise.all([
    db.applicationPosition.findMany({ where: { active: true }, orderBy: [{ position: "asc" }, { name: "asc" }] }),
    getSetting("privacy"),
  ]);
  const withQuestions = await Promise.all(positions.map(async (p) => ({
    id: p.id, key: p.key, name: p.name, description: p.description, requirements: reqList(p.requirements),
    questions: (await questionsFor(p.id)).map((q) => ({
      id: q.id, label: q.label, placeholder: q.placeholder, type: q.type, required: q.required,
      options: Array.isArray(q.options) ? (q.options as string[]) : [], minLength: q.minLength, maxLength: q.maxLength,
    })),
  })));
  return { positions: withQuestions, retentionDays: privacy.applicationRetentionDays };
}

export type SubmitInput = { positionId: unknown; discordId: unknown; consent: boolean; requirementsConfirmed: boolean; website: unknown; answers: Record<string, string>; files?: File[] };
export type SubmitResult = { ok: true; number: string; position: string; discord: string } | { ok: false; error: string };

export async function submitPublicApplication(input: SubmitInput, ip: string): Promise<SubmitResult> {
  // Bots füllen das unsichtbare Feld aus → so tun, als sei alles gut, aber nichts speichern.
  if (typeof input.website === "string" && input.website.trim()) return { ok: true, number: "—", position: "", discord: "" };

  const parsed = publicApplicationSchema.safeParse({ positionId: input.positionId, discordId: input.discordId, consent: input.consent, website: "" });
  if (!parsed.success) return { ok: false, error: t(parsed.error.issues[0].message) };
  const { positionId, discordId } = parsed.data;
  const position = await db.applicationPosition.findFirst({ where: { id: positionId, active: true }, select: { requirements: true, name: true } });
  if (!position) return { ok: false, error: t("Diese Position nimmt gerade keine Bewerbungen an.") };
  if (position.requirements?.trim() && !input.requirementsConfirmed) return { ok: false, error: t("Bitte bestätige, dass du die Bewerbungskriterien erfüllst.") };

  const files = (input.files ?? []).filter((f) => f.name !== "");
  const fileError = checkApplyFiles(files);
  if (fileError) return { ok: false, error: fileError };

  const [ipLimit, idLimit] = await Promise.all([rateLimit(`apply:ip:${ip}`, 5, 60 * 60), rateLimit(`apply:id:${discordId}`, 3, 24 * 60 * 60)]);
  if (!ipLimit.ok || !idLimit.ok) return { ok: false, error: t("Zu viele Bewerbungen in kurzer Zeit. Bitte versuche es später noch einmal.") };

  // Nur Mitglieder unseres Discord-Servers – sonst kann das Team kein Ticket mit dir öffnen.
  let member;
  try {
    member = await fetchGuildMember(discordId);
  } catch (e) {
    if (e instanceof DiscordCheckUnavailable) return { ok: false, error: t("Deine Discord-Mitgliedschaft konnte gerade nicht geprüft werden. Bitte versuche es in ein paar Minuten noch einmal.") };
    throw e;
  }
  if (!member) return { ok: false, error: t("Mit dieser Discord-ID bist du nicht auf unserem Discord-Server. Tritt zuerst dem Server bei und prüfe, ob du deine eigene ID kopiert hast.") };

  const open = await db.application.findFirst({ where: { applicantDiscordId: discordId, positionId, status: { in: [...OPEN] } }, include: { jobPosition: true } });
  if (open) return { ok: false, error: t("Du hast bereits eine offene Bewerbung ({0}) als {1}.", applicationNo(open.number), open.jobPosition.name) };

  const answers: Record<string, string> = {};
  for (const [k, v] of Object.entries(input.answers ?? {}).slice(0, 60)) if (typeof v === "string") answers[k.slice(0, 40)] = v.slice(0, 4000);
  // Dateien erst nach allen anderen Prüfungen speichern; bei einem Fehler wieder entfernen.
  const stored: Awaited<ReturnType<typeof storeFile>>[] = [];
  try {
    for (const f of files) stored.push(await storeFile(f, { applicationOnly: true, maxBytes: 50 * 1024 * 1024 }));
    const app = await submitApplication({ positionId, applicantName: member.displayName, applicantDiscordId: member.id, applicantDiscordTag: member.username.toLowerCase(), answers, source: "WEB", attachments: stored });
    return { ok: true, number: applicationNo(app.number), position: position.name, discord: member.username };
  } catch (e) {
    await Promise.all(stored.map((s) => deleteStoredFile(s.storagePath)));
    if (e instanceof ApplicationError || e instanceof UploadError) return { ok: false, error: e.message };
    throw e;
  }
}

export type StatusResult = { ok: true; number: string; position: string; status: string; submittedAt: string; updatedAt: string } | { ok: false; error: string };
const NOT_FOUND = "Keine Bewerbung mit dieser Nummer und dieser Discord-ID bzw. diesem Discord-Namen gefunden. Bitte prüfe beide Angaben.";

/** Bewerbungsstand – nur mit Nummer UND passender Discord-ID bzw. passendem Namen. */
export async function lookupApplicationStatus(input: { number: unknown; discord: unknown }, ip: string): Promise<StatusResult> {
  const parsed = statusLookupSchema.safeParse({ number: String(input.number ?? "").slice(0, 20), discord: String(input.discord ?? "").slice(0, 40) });
  if (!parsed.success) return { ok: false, error: t(parsed.error.issues[0].message) };
  const limit = await rateLimit(`apply-status:ip:${ip}`, 20, 60 * 60);
  if (!limit.ok) return { ok: false, error: t("Zu viele Abfragen in kurzer Zeit. Bitte versuche es später noch einmal.") };
  const app = await db.application.findUnique({ where: { number: parsed.data.number }, include: { jobPosition: { select: { name: true } } } });
  const who = parsed.data.discord.toLowerCase();
  const matches = !!app && !app.anonymizedAt && (app.applicantDiscordId === who || (app.applicantDiscordTag ?? "").toLowerCase() === who);
  if (!app || !matches) return { ok: false, error: t(NOT_FOUND) };
  return { ok: true, number: applicationNo(app.number), position: app.jobPosition.name, status: app.status, submittedAt: app.submittedAt.toISOString(), updatedAt: app.updatedAt.toISOString() };
}
