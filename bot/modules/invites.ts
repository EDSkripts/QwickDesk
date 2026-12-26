import { EmbedBuilder, MessageFlags, type ChatInputCommandInteraction, type Guild, type GuildMember, type Invite, type PartialGuildMember } from "discord.js";
import { t } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { fillTemplate } from "@/lib/bot/modules";
import { recordError } from "@/lib/server/events";
import { COLORS } from "../context";
import { textChannel } from "./common";
import { cfg, enabled } from "./state";

/** code → { uses, inviterId, inviterTag } */
const cache = new Map<string, { uses: number; inviterId: string | null; inviterTag: string | null }>();
let vanityUses = 0;

export async function prime(guild: Guild) {
  const invites = await guild.invites.fetch().catch(() => null);
  if (!invites) return false; // Recht „Server verwalten“ fehlt
  cache.clear();
  for (const i of invites.values()) cache.set(i.code, { uses: i.uses ?? 0, inviterId: i.inviter?.id ?? null, inviterTag: i.inviter?.username ?? null });
  vanityUses = guild.vanityURLCode ? ((await guild.fetchVanityData().catch(() => null))?.uses ?? 0) : 0;
  return true;
}

export function onInviteCreate(i: Invite) {
  cache.set(i.code, { uses: i.uses ?? 0, inviterId: i.inviter?.id ?? null, inviterTag: i.inviter?.username ?? null });
}
export function onInviteDelete(i: Invite) {
  // Einmal-Einladungen verschwinden beim Benutzen – Eintrag kurz behalten, damit der Beitritt noch zugeordnet werden kann
  setTimeout(() => cache.delete(i.code), 10_000);
}

export async function onMemberJoin(m: GuildMember) {
  if (!enabled("invites") || m.user.bot) return;
  const before = new Map(cache);
  const now = await m.guild.invites.fetch().catch(() => null);
  let used: { code: string; inviterId: string | null; inviterTag: string | null } | null = null;
  if (now) {
    for (const i of now.values()) {
      const prev = before.get(i.code);
      if ((i.uses ?? 0) > (prev?.uses ?? 0)) { used = { code: i.code, inviterId: i.inviter?.id ?? null, inviterTag: i.inviter?.username ?? null }; break; }
    }
    if (!used) {
      // Einladung mit max. Nutzungen ist nach dem Beitritt verschwunden
      const gone = [...before.entries()].find(([code]) => !now.has(code));
      if (gone) used = { code: gone[0], inviterId: gone[1].inviterId, inviterTag: gone[1].inviterTag };
    }
    cache.clear();
    for (const i of now.values()) cache.set(i.code, { uses: i.uses ?? 0, inviterId: i.inviter?.id ?? null, inviterTag: i.inviter?.username ?? null });
  }
  if (!used && m.guild.vanityURLCode) {
    const v = await m.guild.fetchVanityData().catch(() => null);
    if (v && (v.uses ?? 0) > vanityUses) used = { code: m.guild.vanityURLCode, inviterId: null, inviterTag: "Vanity-URL" };
    vanityUses = v?.uses ?? vanityUses;
  }
  const c = cfg("invites");
  const fake = c.fakeAccountDays > 0 && Date.now() - m.user.createdTimestamp < c.fakeAccountDays * 86_400_000;
  await db.inviteJoin.create({ data: { memberId: m.id, memberTag: m.user.username, inviterId: used?.inviterId ?? null, inviterTag: used?.inviterTag ?? null, code: used?.code ?? null, fake } });

  const ch = await textChannel(c.logChannelId);
  if (!ch) return;
  const count = used?.inviterId ? await netInvites(used.inviterId) : 0;
  await ch.send({
    content: fillTemplate(c.message, { user: `<@${m.id}>`, inviter: used?.inviterTag ?? t("unbekannt"), invites: count, code: used?.code ?? "—" }) + (fake ? t(" ⚠️ *neues Konto*") : ""),
    allowedMentions: { users: [m.id] },
  }).catch((e) => recordError("bot", e, "Einladungs-Log"));
}

export async function onMemberLeave(m: GuildMember | PartialGuildMember) {
  if (!enabled("invites")) return;
  const last = await db.inviteJoin.findFirst({ where: { memberId: m.id, leftAt: null }, orderBy: { joinedAt: "desc" } });
  if (last) await db.inviteJoin.update({ where: { id: last.id }, data: { leftAt: new Date() } });
}

async function netInvites(inviterId: string) {
  const [total, left, fake] = await Promise.all([
    db.inviteJoin.count({ where: { inviterId } }),
    db.inviteJoin.count({ where: { inviterId, leftAt: { not: null } } }),
    db.inviteJoin.count({ where: { inviterId, fake: true, leftAt: null } }),
  ]);
  return total - left - fake;
}

export async function command(i: ChatInputCommandInteraction) {
  if (!enabled("invites")) return i.reply({ content: t("Die Einladungsnachverfolgung ist deaktiviert."), flags: MessageFlags.Ephemeral });
  const user = i.options.getUser("user");
  if (user) {
    const [total, left, fake] = await Promise.all([
      db.inviteJoin.count({ where: { inviterId: user.id } }),
      db.inviteJoin.count({ where: { inviterId: user.id, leftAt: { not: null } } }),
      db.inviteJoin.count({ where: { inviterId: user.id, fake: true, leftAt: null } }),
    ]);
    return i.reply({ embeds: [new EmbedBuilder().setColor(COLORS.brand).setTitle(t("📨 Einladungen von {0}", user.username)).setDescription(t("**{0}** netto\n{1} gesamt · {2} verlassen · {3} neue Konten", total - left - fake, total, left, fake))] });
  }
  const rows = await db.inviteJoin.groupBy({ by: ["inviterId", "inviterTag"], where: { inviterId: { not: null }, leftAt: null, fake: false }, _count: true, orderBy: { _count: { inviterId: "desc" } }, take: 10 });
  const medal = ["🥇", "🥈", "🥉"];
  return i.reply({
    embeds: [new EmbedBuilder().setColor(COLORS.brand).setTitle(t("🏆 Einladungs-Rangliste")).setDescription(rows.length ? rows.map((r, n) => `${medal[n] ?? `\`${n + 1}.\``} <@${r.inviterId}> – **${r._count}**`).join("\n") : t("Noch keine Einladungen erfasst."))],
    allowedMentions: { parse: [] },
  });
}
