import { markRequestTenant } from "@/lib/server/db";
import { t } from "@/lib/i18n";
import { clientIp, json, preflight, readJson } from "@/lib/server/public-cors";
import { publicPositions, submitPublicApplication } from "@/lib/services/public-apply";
import { answersFromForm } from "@/lib/public-application";

export const dynamic = "force-dynamic";

export const OPTIONS = (req: Request) => preflight(req);

/** Offene Positionen mit Kriterien und Fragen */
export async function GET(req: Request) {
  markRequestTenant(null); // öffentlich: immer Hauptdatenbank
  return json(req, await publicPositions());
}

/**
 * Bewerbung einreichen – als multipart/form-data (mit Anhängen, Feld `files`) oder als JSON.
 * Gleiche Feldnamen wie im Formular: positionId, discordId, consent, requirements, website, q_<FrageId>.
 */
export async function POST(req: Request) {
  markRequestTenant(null); // öffentlich: immer Hauptdatenbank
  const type = req.headers.get("content-type") ?? "";
  const ip = clientIp(req);

  if (type.startsWith("multipart/form-data")) {
    const len = Number(req.headers.get("content-length") ?? 0);
    if (len > 55 * 1024 * 1024) return json(req, { ok: false, error: t("Deine Anhänge sind zusammen zu groß (max. 50 MB).") }, 413);
    const form = await req.formData().catch(() => null);
    if (!form) return json(req, { ok: false, error: t("Ungültige Anfrage.") }, 400);
    const r = await submitPublicApplication({
      positionId: form.get("positionId"), discordId: form.get("discordId"), consent: form.get("consent") === "on",
      requirementsConfirmed: form.get("requirements") === "on", website: form.get("website"),
      answers: answersFromForm(form.entries()), files: form.getAll("files").filter((f): f is File => f instanceof File),
    }, ip);
    return json(req, r, r.ok ? 200 : 422);
  }

  const b = await readJson(req);
  if (!b) return json(req, { ok: false, error: t("Ungültige Anfrage.") }, 400);
  const answers = b.answers && typeof b.answers === "object" && !Array.isArray(b.answers) ? (b.answers as Record<string, string>) : {};
  const r = await submitPublicApplication({
    positionId: b.positionId, discordId: b.discordId, consent: b.consent === true, requirementsConfirmed: b.requirementsConfirmed === true, website: b.website, answers,
  }, ip);
  return json(req, r, r.ok ? 200 : 422);
}
