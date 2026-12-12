import { clientIp, json, preflight, readJson } from "@/lib/server/public-cors";
import { publicPositions, submitPublicApplication } from "@/lib/services/public-apply";

export const dynamic = "force-dynamic";

export const OPTIONS = (req: Request) => preflight(req);

/** Offene Positionen mit Kriterien und Fragen */
export async function GET(req: Request) {
  return json(req, await publicPositions());
}

/** Bewerbung einreichen */
export async function POST(req: Request) {
  const b = await readJson(req);
  if (!b) return json(req, { ok: false, error: "Ungültige Anfrage." }, 400);
  const answers = b.answers && typeof b.answers === "object" && !Array.isArray(b.answers) ? (b.answers as Record<string, string>) : {};
  const r = await submitPublicApplication({
    positionId: b.positionId, discordId: b.discordId, consent: b.consent === true, requirementsConfirmed: b.requirementsConfirmed === true, website: b.website, answers,
  }, clientIp(req));
  return json(req, r, r.ok ? 200 : 422);
}
