import {
  EmbedBuilder, MessageFlags, PermissionFlagsBits,
  type ChatInputCommandInteraction, type Guild, type GuildMember, type Message,
} from "discord.js";
import { t as tt } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { recordError, recordEvent } from "@/lib/server/events";
import { CASE_TYPES, fmtDuration, type CaseType } from "@/lib/bot/mod-types";
import { getGuild } from "../context";
import { hasPerm, isGuildAdmin, linkedUser, memberHasRole } from "../perms";
import { textChannel } from "./common";
import { cfg, enabled } from "./state";

type Mod = { id: string | null; tag: string };
export type ModRequest = { targetId: string; type: Exclude<CaseType, "NOTE">; reason: string; durationMin?: number; deleteDays?: number; /** Kick per Bann + sofortiger Entbannung (löscht dabei die Nachrichten) */ softban?: boolean; moderator: Mod; source: "DISCORD" | "WEB" | "SYSTEM" };

/** Darf dieses Mitglied moderieren? (Discord-Recht, Mod-Rolle oder Dashboard-Recht bot.moderate) */
export async function isModerator(member: GuildMember | null | undefined, flag: bigint = PermissionFlagsBits.ModerateMembers) {
  if (!member) return false;
  if (isGuildAdmin(member) || member.permissions.has(flag)) return true;
  if (memberHasRole(member, cfg("moderation").modRoleIds)) return true;
  return hasPerm(await linkedUser(member.id), "bot.moderate");
}

async function log(c: { number: number; type: string; targetId: string; targetTag: string; moderatorTag: string; reason: string | null; durationMs: number | null }, extra?: string) {
  const ch = await textChannel(cfg("moderation").logChannelId);
  if (!ch) return;
  const t = CASE_TYPES[c.type as CaseType];
  const e = new EmbedBuilder()
    .setColor(t?.color ?? 0x64748b)
    .setAuthor({ name: tt("Fall #{0} · {1}", c.number, t?.label ?? c.type) })
    .addFields(
      { name: tt("Mitglied"), value: `<@${c.targetId}> (${c.targetTag})`, inline: true },
      { name: "Moderator", value: c.moderatorTag, inline: true },
      ...(c.durationMs ? [{ name: tt("Dauer"), value: fmtDuration(c.durationMs), inline: true }] : []),
      { name: tt("Grund"), value: (c.reason ?? "—").slice(0, 1024) },
    )
    .setTimestamp();
  if (extra) e.setFooter({ text: extra });
  await ch.send({ embeds: [e], allowedMentions: { parse: [] } });
}

async function dm(guild: Guild, userId: string, type: CaseType, reason: string, durationMs?: number | null) {
  if (!cfg("moderation").dmOnAction) return;
  const user = await guild.client.users.fetch(userId).catch(() => null);
  const t = CASE_TYPES[type];
  await user?.send({
    embeds: [new EmbedBuilder().setColor(t.color).setTitle(tt("{0} {1} auf {2}", t.icon, t.label, guild.name)).setDescription(tt("**Grund:** {0}{1}", reason, durationMs ? tt("\n**Dauer:** {0}", fmtDuration(durationMs)) : "")).setTimestamp()],
  }).catch(() => undefined); // DMs evtl. geschlossen
}

/** Führt eine Maßnahme in Discord aus und legt den Fall an. Wirft bei fehlenden Rechten verständliche Fehler. */
export async function perform(r: ModRequest) {
  const guild = await getGuild();
  if (!guild) throw new Error(tt("Server nicht verfügbar"));
  const member = await guild.members.fetch(r.targetId).catch(() => null);
  const user = member?.user ?? (await guild.client.users.fetch(r.targetId).catch(() => null));
  if (!user) throw new Error(tt("Nutzer nicht gefunden"));
  const tag = user.tag ?? user.username;
  if (member && member.id === guild.ownerId) throw new Error(tt("Der Serverbesitzer kann nicht moderiert werden."));
  let durationMs: number | null = null;

  switch (r.type) {
    case "WARN":
      if (!member) throw new Error(tt("Das Mitglied ist nicht auf dem Server."));
      await dm(guild, r.targetId, "WARN", r.reason);
      break;
    case "TIMEOUT":
      if (!member?.moderatable) throw new Error(tt("Timeout nicht möglich – Bot-Rolle zu niedrig oder Mitglied nicht auf dem Server."));
      durationMs = Math.min(r.durationMin ?? 60, 40320) * 60_000;
      await member.timeout(durationMs, r.reason.slice(0, 400));
      await dm(guild, r.targetId, "TIMEOUT", r.reason, durationMs);
      break;
    case "UNTIMEOUT":
      if (!member?.moderatable) throw new Error(tt("Mitglied nicht gefunden oder nicht moderierbar."));
      await member.timeout(null, r.reason.slice(0, 400));
      await db.modCase.updateMany({ where: { targetId: r.targetId, type: "TIMEOUT", active: true }, data: { active: false } });
      break;
    case "KICK":
      if (!member?.kickable) throw new Error(tt("Kick nicht möglich – Bot-Rolle zu niedrig oder Mitglied nicht auf dem Server."));
      await dm(guild, r.targetId, "KICK", r.reason);
      if (r.softban && member.bannable) {
        await guild.members.ban(r.targetId, { reason: r.reason.slice(0, 400), deleteMessageSeconds: Math.min(r.deleteDays ?? 1, 7) * 86_400 });
        await guild.members.unban(r.targetId, tt("Softban: sofort wieder entbannt")).catch(() => undefined);
      } else {
        await member.kick(r.reason.slice(0, 400));
      }
      break;
    case "BAN":
      if (member && !member.bannable) throw new Error(tt("Bann nicht möglich – Bot-Rolle zu niedrig."));
      await dm(guild, r.targetId, "BAN", r.reason);
      await guild.members.ban(r.targetId, { reason: r.reason.slice(0, 400), deleteMessageSeconds: Math.min(r.deleteDays ?? 0, 7) * 86_400 });
      break;
    case "UNBAN":
      await guild.members.unban(r.targetId, r.reason.slice(0, 400));
      await db.modCase.updateMany({ where: { targetId: r.targetId, type: "BAN", active: true }, data: { active: false } });
      break;
    case "AUTOMOD":
      break;
  }

  const c = await db.modCase.create({
    data: {
      type: r.type, targetId: r.targetId, targetTag: tag, moderatorId: r.moderator.id, moderatorTag: r.moderator.tag, reason: r.reason, source: r.source,
      durationMs, expiresAt: durationMs ? new Date(Date.now() + durationMs) : null, active: !["UNTIMEOUT", "UNBAN"].includes(r.type),
    },
  });
  await log(c).catch((e) => recordError("bot", e, "Mod-Log"));
  await recordEvent({
    type: "mod_case", category: "security", module: "Moderation", actor: { id: null, label: r.moderator.tag }, source: r.source === "WEB" ? "WEB" : r.source === "SYSTEM" ? "SYSTEM" : "DISCORD",
    report: ["BAN", "KICK"].includes(r.type), summary: tt("Fall #{0}: {1} für {2}", c.number, CASE_TYPES[r.type].label, tag),
  });
  if (r.type === "WARN") await escalate(r.targetId, tag).catch((e) => recordError("bot", e, "Eskalation"));
  return c;
}

async function escalate(targetId: string, tag: string) {
  const warns = await db.modCase.count({ where: { targetId, type: "WARN", active: true } });
  const step = cfg("moderation").escalation.find((s) => s.warns === warns);
  if (!step) return;
  await perform({ targetId, type: step.action, durationMin: step.durationMin, reason: tt("Automatische Eskalation: {0} aktive Verwarnungen", warns), moderator: { id: null, tag: tt("Auto-Eskalation") }, source: "SYSTEM" })
    .catch((e) => recordError("bot", e, `Eskalation für ${tag}`));
}

// ───────────── Slash-Befehle ─────────────

const FLAG: Record<string, bigint> = {
  warn: PermissionFlagsBits.ModerateMembers, warnings: PermissionFlagsBits.ModerateMembers, timeout: PermissionFlagsBits.ModerateMembers,
  untimeout: PermissionFlagsBits.ModerateMembers, kick: PermissionFlagsBits.KickMembers, ban: PermissionFlagsBits.BanMembers,
  unban: PermissionFlagsBits.BanMembers, clear: PermissionFlagsBits.ManageMessages, case: PermissionFlagsBits.ModerateMembers,
};
export const MOD_COMMANDS = Object.keys(FLAG);

export async function command(i: ChatInputCommandInteraction) {
  if (!enabled("moderation")) return i.reply({ content: tt("Das Moderationsmodul ist deaktiviert."), flags: MessageFlags.Ephemeral });
  const me = i.member as GuildMember;
  if (!(await isModerator(me, FLAG[i.commandName]))) return i.reply({ content: tt("Dafür fehlt dir die Berechtigung."), flags: MessageFlags.Ephemeral });
  const mod: Mod = { id: i.user.id, tag: i.user.tag ?? i.user.username };
  const reason = i.options.getString("reason") ?? tt("Kein Grund angegeben");

  if (i.commandName === "warnings") {
    const u = i.options.getUser("user", true);
    const cases = await db.modCase.findMany({ where: { targetId: u.id }, orderBy: { createdAt: "desc" }, take: 15 });
    const active = cases.filter((c) => c.type === "WARN" && c.active).length;
    const e = new EmbedBuilder().setColor(0xf5a524).setTitle(tt("Fallakte: {0}", u.username)).setDescription(
      cases.length ? cases.map((c) => `\`#${c.number}\` ${CASE_TYPES[c.type as CaseType]?.icon ?? ""} **${CASE_TYPES[c.type as CaseType]?.label ?? c.type}**${c.active ? "" : " ~~aufgehoben~~"} · <t:${Math.floor(c.createdAt.getTime() / 1000)}:d>\n${(c.reason ?? "—").slice(0, 120)}`).join("\n") : tt("Keine Einträge."),
    ).setFooter({ text: tt("{0} aktive Verwarnung(en)", active) });
    return i.reply({ embeds: [e], flags: MessageFlags.Ephemeral });
  }
  if (i.commandName === "case") {
    const c = await db.modCase.findUnique({ where: { number: i.options.getInteger("number", true) } });
    if (!c) return i.reply({ content: tt("Fall nicht gefunden."), flags: MessageFlags.Ephemeral });
    const t = CASE_TYPES[c.type as CaseType];
    return i.reply({
      embeds: [new EmbedBuilder().setColor(t?.color ?? 0x64748b).setTitle(tt("Fall #{0} · {1}", c.number, t?.label ?? c.type)).addFields(
        { name: tt("Mitglied"), value: `<@${c.targetId}> (${c.targetTag})`, inline: true }, { name: "Moderator", value: c.moderatorTag, inline: true },
        { name: "Status", value: c.active ? tt("aktiv") : tt("aufgehoben"), inline: true }, { name: tt("Grund"), value: c.reason ?? "—" },
      ).setTimestamp(c.createdAt)], flags: MessageFlags.Ephemeral,
    });
  }
  if (i.commandName === "clear") {
    const n = i.options.getInteger("amount", true);
    const user = i.options.getUser("user");
    const ch = i.channel;
    if (!ch || !("bulkDelete" in ch)) return i.reply({ content: tt("Hier nicht möglich."), flags: MessageFlags.Ephemeral });
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const msgs = await ch.messages.fetch({ limit: 100 });
    const pick = [...msgs.values()].filter((m) => !user || m.author.id === user.id).slice(0, n);
    const deleted = await ch.bulkDelete(pick, true);
    await log({ number: 0, type: "NOTE", targetId: user?.id ?? i.user.id, targetTag: user?.username ?? "—", moderatorTag: mod.tag, reason: tt("{0} Nachrichten in <#{1}> gelöscht", deleted.size, ch.id), durationMs: null }, "/clear").catch(() => undefined);
    return i.editReply(tt("🧹 {0} Nachricht(en) gelöscht{1}.", deleted.size, deleted.size < pick.length ? tt(" (ältere als 14 Tage kann Discord nicht sammelweise löschen)") : ""));
  }

  const type = ({ warn: "WARN", timeout: "TIMEOUT", untimeout: "UNTIMEOUT", kick: "KICK", ban: "BAN", unban: "UNBAN" } as const)[i.commandName as "warn"];
  const targetId = i.commandName === "unban" ? i.options.getString("user_id", true).trim() : i.options.getUser("user", true).id;
  if (!/^\d{17,20}$/.test(targetId)) return i.reply({ content: tt("Ungültige Nutzer-ID."), flags: MessageFlags.Ephemeral });
  if (targetId === i.user.id) return i.reply({ content: tt("Du kannst dich nicht selbst moderieren."), flags: MessageFlags.Ephemeral });
  const target = await i.guild!.members.fetch(targetId).catch(() => null);
  if (target && target.roles.highest.position >= me.roles.highest.position && i.guild!.ownerId !== me.id)
    return i.reply({ content: tt("Das Mitglied hat eine gleich hohe oder höhere Rolle als du."), flags: MessageFlags.Ephemeral });
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  try {
    const c = await perform({ targetId, type, reason, durationMin: i.options.getInteger("duration") ?? 60, deleteDays: i.options.getInteger("delete_days") ?? 0, moderator: mod, source: "DISCORD" });
    return i.editReply(tt("{0} Fall **#{1}** angelegt: {2} für <@{3}>.", CASE_TYPES[type].icon, c.number, CASE_TYPES[type].label, targetId));
  } catch (e) {
    return i.editReply(`❌ ${e instanceof Error ? e.message : tt("Fehlgeschlagen")}`);
  }
}

// ───────────── Wortfilter / Link- und Einladungsfilter ─────────────

const INVITE = /(discord\.gg|discord(?:app)?\.com\/invite)\/[\w-]+/i;
const LINK = /https?:\/\/([^\s/]+)/gi;

/** Gibt true zurück, wenn die Nachricht entfernt wurde. */
export async function filterMessage(m: Message<true>) {
  if (!enabled("moderation") || !m.member) return false;
  const f = cfg("moderation").filters;
  if (!f.invites && !f.links && !f.badWords.length) return false;
  if (f.exemptChannelIds.includes(m.channelId) || memberHasRole(m.member, f.exemptRoleIds)) return false;
  if (await isModerator(m.member, PermissionFlagsBits.ManageMessages)) return false;

  const content = m.content.toLowerCase();
  let hit: string | null = null;
  if (f.invites && INVITE.test(m.content)) hit = tt("Discord-Einladung");
  if (!hit && f.links) {
    for (const [, host] of m.content.matchAll(LINK)) {
      const h = host.toLowerCase().replace(/^www\./, "");
      if (!f.allowedDomains.some((d) => h === d.toLowerCase() || h.endsWith(`.${d.toLowerCase()}`))) { hit = `Link (${h})`; break; }
    }
  }
  if (!hit) {
    const w = f.badWords.find((b) => b && content.includes(b.toLowerCase()));
    if (w) hit = tt("Verbotenes Wort");
  }
  if (!hit) return false;

  await m.delete().catch(() => undefined);
  const notice = await m.channel.send({ content: tt("<@{0}>, deine Nachricht wurde entfernt ({1}).", m.author.id, hit), allowedMentions: { users: [m.author.id] } }).catch(() => null);
  if (notice) setTimeout(() => void notice.delete().catch(() => undefined), 6_000);
  const reason = tt("Auto-Moderation: {0} in #{1}", hit, "name" in m.channel ? m.channel.name : m.channelId);
  const type = f.action === "DELETE_WARN" ? "WARN" : f.action === "DELETE_TIMEOUT" ? "TIMEOUT" : "AUTOMOD";
  await perform({ targetId: m.author.id, type, durationMin: f.timeoutMin, reason, moderator: { id: null, tag: tt("Auto-Moderation") }, source: "SYSTEM" })
    .catch((e) => recordError("bot", e, "Auto-Moderation"));
  return true;
}
