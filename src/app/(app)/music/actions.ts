"use server";

import { z } from "zod";
import { t } from "@/lib/i18n";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { decryptSecret, encryptSecret } from "@/lib/server/crypto";

/** Token des separaten Musik-Bots speichern (verschlüsselt, wird nie wieder angezeigt). */
export const saveMusicBotToken = secureAction("bot.configure", z.object({ token: z.string().trim().min(1).max(200) }), async ({ token }, user) => {
  if (!/^[\w-]{20,}\.[\w-]{4,}\.[\w-]{20,}$/.test(token)) throw new ActionError(t("Das sieht nicht nach einem gültigen Bot-Token aus."));
  const main = await db.discordSettings.findUnique({ where: { id: "default" }, select: { botTokenEnc: true } });
  if (main?.botTokenEnc && token.split(".")[0] === tokenUserPart(main.botTokenEnc)) {
    throw new ActionError(t("Das ist der Token des Haupt-Bots. Der Musik-Bot braucht ein eigenes, separates Bot-Konto."));
  }
  await db.discordSettings.upsert({ where: { id: "default" }, create: { id: "default", musicBotTokenEnc: encryptSecret(token) }, update: { musicBotTokenEnc: encryptSecret(token) } });
  await recordEvent({
    type: "music_bot_token_changed", category: "security", module: "Musik-Bot", actor: actorOf(user), source: "WEB",
    summary: t("Token des Musik-Bots hinterlegt"), audit: { action: "update", entityType: "DiscordSettings", newValue: { musicTokenChanged: true } },
  });
  return { ok: true, message: t("Gespeichert – der Musik-Bot meldet sich innerhalb von 15 Sekunden an.") };
});

/** Aktuellen Titel überspringen – der Musik-Bot prüft das alle 3 Sekunden. */
export const skipMusicTrack = secureAction("bot.configure", z.object({}), async (_i, user) => {
  await db.setting.upsert({
    where: { key: "botstate:music.skip" },
    create: { key: "botstate:music.skip", value: { at: Date.now(), by: user.displayName } },
    update: { value: { at: Date.now(), by: user.displayName } },
  });
  await recordEvent({ type: "music_skipped", category: "bot", module: "Musik-Bot", actor: actorOf(user), source: "WEB", summary: t("Titel im Musik-Bot übersprungen") });
  return { ok: true, message: t("Übersprungen – der nächste Titel startet in wenigen Sekunden.") };
});

export const removeMusicBotToken = secureAction("bot.configure", z.object({}), async (_i, user) => {
  await db.discordSettings.update({ where: { id: "default" }, data: { musicBotTokenEnc: null } });
  await recordEvent({ type: "music_bot_token_removed", category: "security", module: "Musik-Bot", actor: actorOf(user), source: "WEB", summary: t("Token des Musik-Bots entfernt"), audit: { action: "delete", entityType: "DiscordSettings" } });
  return { ok: true, message: t("Token entfernt – der Musik-Bot meldet sich ab.") };
});

function tokenUserPart(enc: string) {
  try { return decryptSecret(enc).split(".")[0]; } catch { return null; }
}
