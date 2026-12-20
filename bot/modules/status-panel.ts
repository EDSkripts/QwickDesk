/**
 * Status-Panel: eine feste Einbettung mit dem Live-Status von QwickDesk und einem Knopf zur Statusseite.
 * Der Bot gleicht sie jede Minute mit den Daten der Statusseite ab und bearbeitet sie nur bei Änderungen
 * (spätestens alle 30 Minuten, damit der Zeitstempel stimmt).
 */
import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from "discord.js";
import { loadStatusPage } from "@/lib/server/status-data";
import { buildStatusEmbed, statusFingerprint, type StatusEmbedInput } from "@/lib/status/discord-embed";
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
    new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(data.statusUrl).setLabel("Zur Statusseite").setEmoji("📡"),
  );
  return { embeds: [buildStatusEmbed(data)], components: [row], allowedMentions: { parse: [] as [] } };
}

/** Einbettung posten bzw. aktualisieren. force = auch ohne Änderung neu schreiben. */
export async function publish(force = true): Promise<string> {
  const c = cfg("statusPanel");
  const ch = await textChannel(c.channelId);
  if (!ch) throw new Error("Kanal für das Status-Panel nicht gefunden – bitte einen Kanal wählen");
  const data = await input();
  const fp = statusFingerprint(data);
  const st = await getBotState<PanelState>(KEY, { channelId: null, messageId: null, fingerprint: null, at: 0 });
  const same = st.channelId === ch.id && st.messageId;
  if (!force && same && st.fingerprint === fp && Date.now() - st.at < REFRESH_MS) return "unverändert";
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

/** Minütlich aus dem Bot-Takt. */
export async function tick() {
  if (running || !enabled("statusPanel") || !cfg("statusPanel").channelId) return;
  running = true;
  try { await publish(false); } finally { running = false; }
}
