"use server";

import { requestMeta } from "@/lib/auth/session";
import { answersFromForm } from "@/lib/public-application";
import { lookupApplicationStatus, submitPublicApplication } from "@/lib/services/public-apply";

export type ApplyState = { error?: string; values?: Record<string, string>; attempt?: number; done?: { number: string; position: string; discord?: string } } | undefined;

/** Eingaben zurückgeben, damit das Formular nach einem Fehler nicht leer ist (React setzt Formulare nach dem Absenden zurück). */
function keep(formData: FormData, error: string): ApplyState {
  const values: Record<string, string> = {};
  for (const [k, v] of formData.entries()) if (typeof v === "string" && (k === "discordId" || k === "consent" || k === "requirements" || k.startsWith("q_"))) values[k] = v.slice(0, 4000);
  return { error, values, attempt: Date.now() };
}

export async function applyAction(_prev: ApplyState, formData: FormData): Promise<ApplyState> {
  const { ip } = await requestMeta();
  const r = await submitPublicApplication({
    positionId: formData.get("positionId"), discordId: formData.get("discordId"), consent: formData.get("consent") === "on",
    requirementsConfirmed: formData.get("requirements") === "on", website: formData.get("website"), answers: answersFromForm(formData.entries()),
  }, ip);
  return r.ok ? { done: { number: r.number, position: r.position, discord: r.discord } } : keep(formData, r.error);
}

export type StatusState =
  | { error?: string; values?: { number: string; discord: string }; result?: { number: string; position: string; status: string; submittedAt: string; updatedAt: string } }
  | undefined;

/** Bewerbungsstand abfragen – nur mit Nummer UND passendem Discord-Namen, damit niemand fremde Bewerbungen durchprobieren kann. */
export async function statusAction(_prev: StatusState, formData: FormData): Promise<StatusState> {
  const values = { number: String(formData.get("number") ?? "").slice(0, 20), discord: String(formData.get("discord") ?? "").slice(0, 40) };
  const { ip } = await requestMeta();
  const r = await lookupApplicationStatus(values, ip);
  if (!r.ok) return { error: r.error, values };
  return { values, result: { number: r.number, position: r.position, status: r.status, submittedAt: r.submittedAt, updatedAt: r.updatedAt } };
}
