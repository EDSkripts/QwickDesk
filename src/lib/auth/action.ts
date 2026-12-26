import "server-only";
import { t, tr } from "@/lib/i18n";
import { z } from "zod";
import { can, type PermissionKey } from "@/lib/permissions";
import { recordError } from "@/lib/server/events";
import { getCurrentUser, getSessionUser, type CurrentUser } from "./dal";
import { rateLimit } from "@/lib/server/rate-limit";

export type ActionResult<T = unknown> = { ok: true; data?: T; message?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

export class ActionError extends Error {}

/**
 * Wrapper für alle Server Actions:
 *  - Session prüfen, Berechtigung prüfen (serverseitig)
 *  - Eingaben mit Zod validieren
 *  - Rate Limit pro Benutzer (Missbrauchsschutz)
 *  - Fehler einheitlich behandeln und protokollieren
 * CSRF: Next.js vergleicht Origin und Host bei Server Actions automatisch.
 */
export function secureAction<S extends z.ZodType, T>(
  perm: PermissionKey | PermissionKey[] | null,
  schema: S,
  handler: (input: z.infer<S>, user: CurrentUser) => Promise<ActionResult<T> | void>,
) {
  return async (raw: z.input<S>): Promise<ActionResult<T>> => {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: (await getSessionUser()) ? t("QwickDesk ist gerade im Wartungsmodus. Bitte versuche es später noch einmal.") : t("Nicht angemeldet.") };
    if (perm) {
      const perms = Array.isArray(perm) ? perm : [perm];
      if (!perms.some((p) => can(user.access, p))) return { ok: false, error: t("Keine Berechtigung für diese Aktion.") };
    }
    const rl = await rateLimit(`action:${user.id}`, 120, 60);
    if (!rl.ok) return { ok: false, error: t("Zu viele Anfragen – bitte kurz warten.") };

    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) fieldErrors[issue.path.join(".")] ??= tr(issue.message);
      return { ok: false, error: tr(parsed.error.issues[0]?.message) ?? t("Ungültige Eingabe."), fieldErrors };
    }
    try {
      const res = await handler(parsed.data, user);
      return res ?? { ok: true };
    } catch (err) {
      if (err instanceof ActionError) return { ok: false, error: tr(err.message) };
      // redirect()/notFound() von Next durchreichen
      if (err && typeof err === "object" && "digest" in err) throw err;
      await recordError("web", err, "Server Action fehlgeschlagen");
      return { ok: false, error: t("Ein unerwarteter Fehler ist aufgetreten.") };
    }
  };
}
