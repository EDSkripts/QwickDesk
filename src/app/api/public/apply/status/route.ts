import { markRequestTenant } from "@/lib/server/db";
import { t } from "@/lib/i18n";
import { clientIp, json, preflight, readJson } from "@/lib/server/public-cors";
import { lookupApplicationStatus } from "@/lib/services/public-apply";

export const dynamic = "force-dynamic";

export const OPTIONS = (req: Request) => preflight(req);

/** Bewerbungsstand per Nummer + Discord-ID/-Name */
export async function POST(req: Request) {
  markRequestTenant(null); // öffentlich: immer Hauptdatenbank
  const b = await readJson(req);
  if (!b) return json(req, { ok: false, error: t("Ungültige Anfrage.") }, 400);
  const r = await lookupApplicationStatus({ number: b.number, discord: b.discord }, clientIp(req));
  return json(req, r, r.ok ? 200 : 404);
}
