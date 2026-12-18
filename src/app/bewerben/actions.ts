"use server";

import { markRequestTenant } from "@/lib/server/db";
import { requestMeta } from "@/lib/auth/session";
import { lookupApplicationStatus } from "@/lib/services/public-apply";

export type StatusState =
  | { error?: string; values?: { number: string; discord: string }; result?: { number: string; position: string; status: string; submittedAt: string; updatedAt: string } }
  | undefined;

/** Bewerbungsstand abfragen – nur mit Nummer UND passendem Discord-Namen, damit niemand fremde Bewerbungen durchprobieren kann. */
export async function statusAction(_prev: StatusState, formData: FormData): Promise<StatusState> {
  markRequestTenant(null); // öffentlich: immer Hauptdatenbank
  const values = { number: String(formData.get("number") ?? "").slice(0, 20), discord: String(formData.get("discord") ?? "").slice(0, 40) };
  const { ip } = await requestMeta();
  const r = await lookupApplicationStatus(values, ip);
  if (!r.ok) return { error: r.error, values };
  return { values, result: { number: r.number, position: r.position, status: r.status, submittedAt: r.submittedAt, updatedAt: r.updatedAt } };
}
