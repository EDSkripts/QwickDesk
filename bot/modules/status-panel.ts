/**
 * Status-Panel: eine feste Einbettung mit dem Live-Status von QwickDesk und einem Knopf zur Statusseite.
 * Der Bot gleicht sie jede Minute mit den Daten der Statusseite ab und bearbeitet sie nur bei Änderungen
 * (spätestens alle 30 Minuten, damit der Zeitstempel stimmt).
 */
import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from "discord.js";
import { t } from "@/lib/i18n";
import { loadStatusPage } from "@/lib/server/status-data";
import { buildStatusEmbed, statusFingerprint, type StatusEmbedInput } from "@/lib/status/discord-embed";
import { loadMaintenances } from "@/lib/server/maintenance";
import { DISCORD_KEEP_MS, buildMaintenanceEmbed, maintenanceEnd, maintenanceFingerprint, maintenancePhase } from "@/lib/status/maintenance";
import { appUrl } from "../context";
import { textChannel } from "./common";
import { cfg, enabled, getBotState, setBotState } from "./state";

type PanelState = { channelId: string | null; messageId: string | null; fingerprint: string | null; at: number };
const KEY = "statusPanel.message";
const REFRESH_MS = 30 * 60_000;
let running = false;

async function input(): Promise<StatusEmbedInput> {
  const d = await loadStatusPage(new Date(), 1);
  return {
    overall: d.overall, lastCheck: d.lastCheck, stale: d.stale, statusUrl: `${appUrl()}/status`,
    services: d.services.map((s) => ({ key: s.key, label: s.label, state: s.state, message: s.message })),
    open: d.open.map((i) => ({ title: i.title, impact: i.impact, phase: i.phase, startedAt: i.startedAt, updates: i.updates })),
  };
}

function payload(data: StatusEmbedInput) {
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(data.statusUrl).setLabel(t("Zur Statusseite")).setEmoji("📡"),
  );
  return { embeds: [buildStatusEmbed(data)], components: [row], allowedMentions: { parse: [] as [] } };
}

/** Einbettung posten bzw. aktualisieren. force = auch ohne Änderung neu schreiben. */
export async function publish(force = true): Promise<string> {
  const c = cfg("statusPanel");
  const ch = await textChannel(c.channelId);
  if (!ch) throw new Error(t("Kanal für das Status-Panel nicht gefunden – bitte einen Kanal wählen"));
  const data = await input();
  const fp = statusFingerprint(data);
  const st = await getBotState<PanelState>(KEY, { channelId: null, messageId: null, fingerprint: null, at: 0 });
  const same = st.channelId === ch.id && st.messageId;
  if (!force && same && st.fingerprint === fp && Date.now() - st.at < REFRESH_MS) return t("unverändert");
  const existing = same ? await ch.messages.fetch(st.messageId!).catch(() => null) : null;
  if (existing) {
    await existing.edit(payload(data));
    await setBotState(KEY, { channelId: ch.id, messageId: existing.id, fingerprint: fp, at: Date.now() });
    return "aktualisiert";
  }
  if (st.messageId && st.channelId && st.channelId !== ch.id) await (await textChannel(st.channelId))?.messages.delete(st.messageId).catch(() => undefined);
  const msg = await ch.send(payload(data));
  await setBotState(KEY, { channelId: ch.id, messageId: msg.id, fingerprint: fp, at: Date.now() });
  return "gepostet";
}

type PostedMaintenance = Record<string, { channelId: string; messageId: string; fingerprint: string }>;
const MKEY = "statusPanel.maintenance";

/**
 * Wartungsarbeiten im eigenen Kanal: neue Wartung → neue Nachricht, Änderung (Beginn, Ende, Absage) → Nachricht bearbeiten,
 * im Dashboard gelöscht → Nachricht löschen. Abgeschlossene Wartungen bleiben stehen.
 */
export async function syncMaintenance(): Promise<string> {
  const channelId = cfg("statusPanel").maintenanceChannelId;
  const ch = await textChannel(channelId);
  if (!ch) return t("kein Kanal");
  const now = Date.now();
  const list = await loadMaintenances();
  const posted = await getBotState<PostedMaintenance>(MKEY, {});
  const next: PostedMaintenance = {};
  let changes = 0;
  for (const m of [...list].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))) {
    const p = posted[m.id];
    const phase = maintenancePhase(m, now);
    const old = now - Date.parse(maintenanceEnd(m)) > DISCORD_KEEP_MS;
    if (!p && (phase === "completed" || phase === "canceled")) continue; // nie gepostet und schon vorbei
    if (p && old) { next[m.id] = p; continue; }
    const fp = maintenanceFingerprint(m, now);
    const body = { embeds: [buildMaintenanceEmbed(m, now)], allowedMentions: { parse: [] as [] } };
    if (p && p.channelId === ch.id) {
      if (p.fingerprint !== fp) {
        const msg = await ch.messages.fetch(p.messageId).catch(() => null);
        if (msg) { await msg.edit(body); changes++; next[m.id] = { ...p, fingerprint: fp }; continue; }
      } else { next[m.id] = p; continue; }
    }
    if (p && p.channelId !== ch.id) await (await textChannel(p.channelId))?.messages.delete(p.messageId).catch(() => undefined);
    const msg = await ch.send(body);
    changes++;
    next[m.id] = { channelId: ch.id, messageId: msg.id, fingerprint: fp };
  }
  // im Dashboard gelöschte Wartungen auch in Discord entfernen
  for (const [id, p] of Object.entries(posted)) {
    if (next[id] || list.some((m) => m.id === id)) continue;
    await (await textChannel(p.channelId))?.messages.delete(p.messageId).catch(() => undefined);
    changes++;
  }
  if (changes || Object.keys(next).length !== Object.keys(posted).length) await setBotState(MKEY, next);
  return changes ? t("{0} Änderung(en)", changes) : t("unverändert");
}

/** Minütlich aus dem Bot-Takt. */
export async function tick() {
  if (running || !enabled("statusPanel")) return;
  const c = cfg("statusPanel");
  if (!c.channelId && !c.maintenanceChannelId) return;
  running = true;
  try {
    if (c.channelId) await publish(false).catch((e) => console.error("[bot] Status-Panel:", e));
    if (c.maintenanceChannelId) await syncMaintenance().catch((e) => console.error("[bot] Wartungsarbeiten:", e));
  } finally { running = false; }
}
