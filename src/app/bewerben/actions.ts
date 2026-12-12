"use server";

import { db } from "@/lib/server/db";
import { rateLimit } from "@/lib/server/rate-limit";
import { requestMeta } from "@/lib/auth/session";
import { ApplicationError, submitApplication } from "@/lib/services/applications";
import { DiscordCheckUnavailable, fetchGuildMember } from "@/lib/server/discord-member";
import { applicationNo } from "@/lib/format";
import { answersFromForm, isHoneypotFilled, publicApplicationSchema, statusLookupSchema } from "@/lib/public-application";

export type ApplyState = { error?: string; values?: Record<string, string>; attempt?: number; done?: { number: string; position: string; discord?: string } } | undefined;

/** Eingaben zurückgeben, damit das Formular nach einem Fehler nicht leer ist (React setzt Formulare nach dem Absenden zurück). */
function keep(formData: FormData, error: string): ApplyState {
  const values: Record<string, string> = {};
  for (const [k, v] of formData.entries()) if (typeof v === "string" && (k === "discordId" || k === "consent" || k === "requirements" || k.startsWith("q_"))) values[k] = v.slice(0, 4000);
  return { error, values, attempt: Date.now() };
}

const OPEN = ["NEW", "IN_REVIEW", "INTERVIEW", "ON_HOLD"] as const;

export async function applyAction(_prev: ApplyState, formData: FormData): Promise<ApplyState> {
  // Bots füllen das unsichtbare Feld aus → so tun, als sei alles gut, aber nichts speichern.
  if (isHoneypotFilled(formData.get("website"))) return { done: { number: "—", position: "" } };

  const parsed = publicApplicationSchema.safeParse({
    positionId: formData.get("positionId"),
    discordId: formData.get("discordId"),
    consent: formData.get("consent") === "on",
    website: "",
  });
  if (!parsed.success) return keep(formData, parsed.error.issues[0].message);
  const { positionId, discordId } = parsed.data;
  const position = await db.applicationPosition.findFirst({ where: { id: positionId, active: true }, select: { requirements: true } });
  if (!position) return keep(formData, "Diese Position nimmt gerade keine Bewerbungen an.");
  if (position.requirements?.trim() && formData.get("requirements") !== "on") return keep(formData, "Bitte bestätige, dass du die Bewerbungskriterien erfüllst.");

  const { ip } = await requestMeta();
  const [ipLimit, idLimit] = await Promise.all([rateLimit(`apply:ip:${ip}`, 5, 60 * 60), rateLimit(`apply:id:${discordId}`, 3, 24 * 60 * 60)]);
  if (!ipLimit.ok || !idLimit.ok) return keep(formData, "Zu viele Bewerbungen in kurzer Zeit. Bitte versuche es später noch einmal.");

  // Nur Mitglieder unseres Discord-Servers – sonst kann das Team kein Ticket mit dir öffnen.
  let member;
  try {
    member = await fetchGuildMember(discordId);
  } catch (e) {
    if (e instanceof DiscordCheckUnavailable) return keep(formData, "Deine Discord-Mitgliedschaft konnte gerade nicht geprüft werden. Bitte versuche es in ein paar Minuten noch einmal.");
    throw e;
  }
  if (!member) return keep(formData, "Mit dieser Discord-ID bist du nicht auf unserem Discord-Server. Tritt zuerst dem Server bei und prüfe, ob du deine eigene ID kopiert hast.");

  const open = await db.application.findFirst({ where: { applicantDiscordId: discordId, positionId, status: { in: [...OPEN] } }, include: { jobPosition: true } });
  if (open) return keep(formData, `Du hast bereits eine offene Bewerbung (${applicationNo(open.number)}) als ${open.jobPosition.name}.`);

  try {
    const app = await submitApplication({ positionId, applicantName: member.displayName, applicantDiscordId: member.id, applicantDiscordTag: member.username.toLowerCase(), answers: answersFromForm(formData.entries()), source: "WEB" });
    const pos = await db.applicationPosition.findUnique({ where: { id: positionId }, select: { name: true } });
    return { done: { number: applicationNo(app.number), position: pos?.name ?? "", discord: member.username } };
  } catch (e) {
    if (e instanceof ApplicationError) return keep(formData, e.message);
    throw e;
  }
}

export type StatusState =
  | { error?: string; values?: { number: string; discord: string }; result?: { number: string; position: string; status: string; submittedAt: string; updatedAt: string } }
  | undefined;

const NOT_FOUND = "Keine Bewerbung mit dieser Nummer und dieser Discord-ID bzw. diesem Discord-Namen gefunden. Bitte prüfe beide Angaben.";

/** Bewerbungsstand abfragen – nur mit Nummer UND passendem Discord-Namen, damit niemand fremde Bewerbungen durchprobieren kann. */
export async function statusAction(_prev: StatusState, formData: FormData): Promise<StatusState> {
  const values = { number: String(formData.get("number") ?? "").slice(0, 20), discord: String(formData.get("discord") ?? "").slice(0, 40) };
  const parsed = statusLookupSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message, values };

  const { ip } = await requestMeta();
  const limit = await rateLimit(`apply-status:ip:${ip}`, 20, 60 * 60);
  if (!limit.ok) return { error: "Zu viele Abfragen in kurzer Zeit. Bitte versuche es später noch einmal.", values };

  const app = await db.application.findUnique({ where: { number: parsed.data.number }, include: { jobPosition: { select: { name: true } } } });
  const who = parsed.data.discord.toLowerCase();
  const matches = !!app && !app.anonymizedAt && (app.applicantDiscordId === who || (app.applicantDiscordTag ?? "").toLowerCase() === who);
  if (!app || !matches) return { error: NOT_FOUND, values };
  return {
    values,
    result: { number: applicationNo(app.number), position: app.jobPosition.name, status: app.status, submittedAt: app.submittedAt.toISOString(), updatedAt: app.updatedAt.toISOString() },
  };
}
