import type { Metadata } from "next";
import { t as tt } from "@/lib/i18n";
import { requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { decryptSecret, maskSecret } from "@/lib/server/crypto";
import { ModuleHeader } from "../bot/ui";
import { MusicEditor } from "./editor";

export const metadata: Metadata = { get title() { return tt("Musik-Bot"); } };

/** Die Bot-ID steckt base64-kodiert im ersten Teil des Tokens – daraus bauen wir den Einladungslink. */
function botIdFromToken(token: string) {
  try {
    const id = Buffer.from(token.split(".")[0]!, "base64").toString("utf8");
    return /^\d{15,25}$/.test(id) ? id : null;
  } catch { return null; }
}

/** Herzschlag jünger als 1 Minute = Musik-Bot läuft */
function isFresh(d: Date | null | undefined) {
  return !!d && Date.now() - d.getTime() < 60_000;
}

export default async function MusicPage() {
  await requirePermission("bot.configure");
  const [m, { channels, roles }, audio, ds, st, np, titles] = await Promise.all([
    loadModule("music"),
    loadGuildCache(),
    db.botAsset.findMany({ where: { kind: "music" }, orderBy: { createdAt: "asc" } }),
    db.discordSettings.findUnique({ where: { id: "default" }, select: { musicBotTokenEnc: true, guildId: true } }),
    db.botStatus.findUnique({ where: { id: "music" } }),
    db.setting.findUnique({ where: { key: "botstate:music.nowPlaying" } }),
    db.setting.findUnique({ where: { key: "botstate:music.titles" } }),
  ]);
  const linkTitles = Object.fromEntries(Object.entries((titles?.value ?? {}) as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === "string"));
  const nowPlaying = np?.value as { title?: string; next?: string | null } | undefined;
  let tokenMasked: string | null = null;
  let botId: string | null = null;
  if (ds?.musicBotTokenEnc) {
    try {
      const t = decryptSecret(ds.musicBotTokenEnc);
      tokenMasked = maskSecret(t);
      botId = botIdFromToken(t);
    } catch { tokenMasked = tt("•••• (nicht entschlüsselbar)"); }
  }
  // Kanal ansehen, Nachrichten senden, Links einbetten, Verlauf lesen, Verbinden, Sprechen
  const invite = botId ? `https://discord.com/oauth2/authorize?client_id=${botId}&scope=bot&permissions=3230720${ds?.guildId ? `&guild_id=${ds.guildId}&disable_guild_select=true` : ""}` : null;
  const fresh = isFresh(st?.lastHeartbeat);
  return (
    <>
      <ModuleHeader moduleKey="music" enabled={m.enabled} />
      <MusicEditor
        initial={m.config} channels={channels} roles={roles} linkTitles={linkTitles}
        audio={audio.map((a) => ({ id: a.id, name: a.name, kind: a.kind, size: a.size }))}
        bot={{ tokenMasked, invite, online: !!(fresh && st?.online), tag: st?.botTag ?? null, nowPlaying: fresh && st?.online ? nowPlaying?.title ?? st?.version ?? null : null, next: fresh && st?.online ? nowPlaying?.next ?? null : null, error: st?.lastError ?? null }}
      />
    </>
  );
}
