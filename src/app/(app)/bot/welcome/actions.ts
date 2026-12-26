"use server";

import { z } from "zod";
import { t } from "@/lib/i18n";
import { secureAction } from "@/lib/auth/action";
import { db } from "@/lib/server/db";
import { readStoredFile } from "@/lib/server/storage";
import { fillTemplate, welcomeSchema } from "@/lib/bot/modules";
import { renderWelcomeCard } from "@/lib/bot/welcome-card";

/** Vorschau der Willkommenskarte mit Beispiel-Mitglied – liefert das Bild als data-URL. */
export const previewWelcomeCard = secureAction(
  "bot.configure",
  z.object({ card: z.record(z.string(), z.unknown()), serverName: z.string().max(100), memberCount: z.number().int().min(0) }),
  async ({ card, serverName, memberCount }) => {
    const config = welcomeSchema.shape.card.parse(card);
    const asset = config.backgroundAssetId ? await db.botAsset.findUnique({ where: { id: config.backgroundAssetId } }) : null;
    const background = asset ? await readStoredFile(asset.storagePath).catch(() => null) : null;
    const vars = { user: t("NeuesMitglied"), username: t("NeuesMitglied"), server: serverName, memberCount: memberCount + 1 };
    const png = await renderWelcomeCard({ config, title: fillTemplate(config.title, vars), subtitle: fillTemplate(config.subtitle, vars), background, fallbackName: t("NeuesMitglied") });
    return { ok: true, data: `data:image/png;base64,${png.toString("base64")}` };
  },
);
