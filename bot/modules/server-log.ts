/**
 * Server-Log & Moderator-Kanal: schreibt Server-Ereignisse als Einbettung in den Log-Kanal.
 * Moderations-Ereignisse (Timeout, Bann, Kick, Honeypot) gehen in den Moderator-Kanal (sonst in den Log-Kanal).
 * Wer eine Aktion ausgelöst hat, liest der Bot aus dem Audit-Log – dafür braucht er „Audit-Log anzeigen“.
 */
import {
  AuditLogEvent, EmbedBuilder, PermissionFlagsBits,
  type Guild, type GuildBan, type GuildChannel, type GuildEmoji, type GuildMember, type Invite, type Message, type NonThreadGuildBasedChannel,
  type PartialGuildMember, type PartialMessage, type PartialUser, type Role, type User, type VoiceState, type DMChannel,
} from "discord.js";
import { t as tt } from "@/lib/i18n";
import { MOD_LOG_EVENTS, type LogEventKey } from "@/lib/bot/modules";
import { permissionNameDe } from "@/lib/bot/permission-names";
import { ctx, guildId } from "../context";
import { textChannel } from "./common";
import { cfg, enabled } from "./state";

const C = { red: 0xf0525f, green: 0x2fc77a, blue: 0x3f90ff, orange: 0xf97316, gray: 0x64748b, purple: 0xa78bfa, yellow: 0xf5a524 } as const;

const cut = (s: string | null | undefined, n = 1000) => {
  const t = (s ?? "").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
const userLine = (u: { id: string; tag?: string; username?: string } | null | undefined) => (u ? `<@${u.id}> · \`${u.tag ?? u.username ?? u.id}\`` : tt("unbekannt"));
const ts = (d: Date | number) => `<t:${Math.floor(new Date(d).getTime() / 1000)}:R>`;

export function isOn(key: LogEventKey) {
  return enabled("serverLog") && cfg("serverLog").events[key];
}

/** Kanäle, deren Änderungen nicht protokolliert werden (eingestellte + Ticket-, Statistik- und temporäre Kanäle). */
function ignored(channelId: string | null | undefined, parentId?: string | null) {
  if (!channelId) return false;
  const c = cfg("serverLog");
  if (c.ignoredChannelIds.includes(channelId) || (parentId && c.ignoredChannelIds.includes(parentId))) return true;
  return false;
}

/** Kanäle, die der Bot selbst laufend umbenennt – deren Kanal-Ereignisse würden den Log fluten. */
function botManaged(ch: { id: string; parentId?: string | null }) {
  if (ctx.settings?.ticketCategoryId && ch.parentId === ctx.settings.ticketCategoryId) return true;
  if (enabled("statsChannels") && cfg("statsChannels").channels.some((s) => s.channelId === ch.id)) return true;
  return false;
}

export async function send(key: LogEventKey, embed: EmbedBuilder, opts: { channelId?: string | null; parentId?: string | null } = {}) {
  if (!isOn(key)) return;
  if (ignored(opts.channelId, opts.parentId)) return;
  const c = cfg("serverLog");
  const target = MOD_LOG_EVENTS.has(key) ? (c.modChannelId ?? c.channelId) : c.channelId;
  const ch = await textChannel(target);
  if (!ch) return;
  await ch.send({ embeds: [embed.setTimestamp()], allowedMentions: { parse: [] } });
}

/** Wer war es? Sucht den passenden, frischen Audit-Log-Eintrag (null ohne Berechtigung oder ohne Treffer). */
async function auditEntry(guild: Guild, type: AuditLogEvent, targetId: string, maxAgeMs = 15_000) {
  if (!guild.members.me?.permissions.has(PermissionFlagsBits.ViewAuditLog)) return null;
  const logs = await guild.fetchAuditLogs({ type, limit: 6 }).catch(() => null);
  const e = logs?.entries.find((x) => (x.targetId ?? (x.target as { id?: string } | null)?.id) === targetId && Date.now() - x.createdTimestamp < maxAgeMs);
  if (!e) return null;
  return { executorId: e.executorId, executor: e.executor ? `<@${e.executorId}> · \`${e.executor.tag}\`` : e.executorId ? `<@${e.executorId}>` : tt("unbekannt"), reason: e.reason };
}

const sameGuild = (g: Guild | null | undefined) => !!g && (!guildId() || g.id === guildId());

// ───────────── Nachrichten ─────────────

export async function onMessageDelete(m: Message | PartialMessage) {
  if (!m.inGuild() || !sameGuild(m.guild) || !isOn("messageDelete")) return;
  if (m.author?.bot && cfg("serverLog").ignoreBots) return;
  const parent = "parentId" in m.channel ? m.channel.parentId : null;
  if (botManaged({ id: m.channelId, parentId: parent })) return;
  const content = m.partial && !m.content ? tt("_Inhalt unbekannt – die Nachricht war vor dem Bot-Start geschrieben._") : cut(m.content, 1800) || tt("_(kein Text)_");
  const e = new EmbedBuilder().setColor(C.red).setTitle(tt("🗑️ Nachricht gelöscht")).setDescription(content)
    .addFields({ name: tt("Kanal"), value: `<#${m.channelId}>`, inline: true }, { name: tt("Verfasser"), value: userLine(m.author), inline: true });
  if (m.author) e.setAuthor({ name: m.author.tag, iconURL: m.author.displayAvatarURL() });
  if (m.attachments.size) e.addFields({ name: tt("Anhänge"), value: m.attachments.map((a) => cut(a.name, 80)).join("\n").slice(0, 1000) });
  await send("messageDelete", e, { channelId: m.channelId, parentId: parent });
}

export async function onMessageUpdate(o: Message | PartialMessage, n: Message | PartialMessage) {
  if (!n.inGuild() || !sameGuild(n.guild) || !isOn("messageUpdate")) return;
  if (n.author?.bot && cfg("serverLog").ignoreBots) return;
  if (o.partial || o.content === n.content) return; // nur echte Textänderungen mit bekanntem Vorher
  const parent = "parentId" in n.channel ? n.channel.parentId : null;
  const e = new EmbedBuilder().setColor(C.yellow).setTitle(tt("✏️ Nachricht bearbeitet")).setURL(n.url)
    .addFields(
      { name: tt("Vorher"), value: cut(o.content) || "_(leer)_" },
      { name: tt("Nachher"), value: cut(n.content) || "_(leer)_" },
      { name: tt("Kanal"), value: tt("<#{0}> · [zur Nachricht]({1})", n.channelId, n.url), inline: true },
      { name: tt("Verfasser"), value: userLine(n.author), inline: true },
    );
  if (n.author) e.setAuthor({ name: n.author.tag, iconURL: n.author.displayAvatarURL() });
  await send("messageUpdate", e, { channelId: n.channelId, parentId: parent });
}

export async function onInviteCreate(i: Invite) {
  if (!sameGuild(i.guild as Guild | null) || !isOn("inviteCreate")) return;
  const e = new EmbedBuilder().setColor(C.blue).setTitle(tt("🔗 Einladung erstellt"))
    .addFields(
      { name: tt("Von"), value: userLine(i.inviter), inline: true },
      { name: "Code", value: `\`${i.code}\``, inline: true },
      { name: tt("Kanal"), value: i.channelId ? `<#${i.channelId}>` : "–", inline: true },
      { name: tt("Gültig"), value: i.expiresAt ? tt("bis {0}", ts(i.expiresAt)) : tt("unbegrenzt"), inline: true },
      { name: tt("Max. Nutzungen"), value: i.maxUses ? String(i.maxUses) : tt("unbegrenzt"), inline: true },
    );
  await send("inviteCreate", e, { channelId: i.channelId });
}

// ───────────── Mitglieder ─────────────

export async function onMemberJoin(m: GuildMember) {
  if (!sameGuild(m.guild) || !isOn("memberJoin")) return;
  const ageDays = Math.floor((Date.now() - m.user.createdTimestamp) / 86_400_000);
  const e = new EmbedBuilder().setColor(C.green).setTitle(tt("📥 Mitglied beigetreten"))
    .setAuthor({ name: m.user.tag, iconURL: m.user.displayAvatarURL() }).setThumbnail(m.user.displayAvatarURL({ size: 128 }))
    .addFields(
      { name: tt("Mitglied"), value: userLine(m.user), inline: true },
      { name: tt("Konto erstellt"), value: `${ts(m.user.createdAt)}${ageDays < 7 ? tt(" ⚠️ sehr neu") : ""}`, inline: true },
      { name: tt("Mitglied Nr."), value: String(m.guild.memberCount), inline: true },
    );
  await send("memberJoin", e);
}

export async function onMemberLeave(m: GuildMember | PartialGuildMember) {
  if (!sameGuild(m.guild)) return;
  // Gekickt? Dann als Moderations-Ereignis
  const kick = isOn("memberKick") ? await auditEntry(m.guild, AuditLogEvent.MemberKick, m.id) : null;
  if (kick) {
    await send("memberKick", new EmbedBuilder().setColor(C.orange).setTitle(tt("👢 Mitglied gekickt"))
      .setAuthor({ name: m.user?.tag ?? m.id, iconURL: m.user?.displayAvatarURL() })
      .addFields({ name: tt("Mitglied"), value: userLine(m.user), inline: true }, { name: tt("Von"), value: kick.executor, inline: true }, { name: tt("Grund"), value: cut(kick.reason, 500) || "–" }));
  }
  if (!isOn("memberLeave")) return;
  const roles = m.roles?.cache.filter((r) => r.id !== m.guild.id).map((r) => `<@&${r.id}>`).join(" ") ?? "";
  const e = new EmbedBuilder().setColor(C.gray).setTitle(tt("📤 Mitglied hat den Server verlassen"))
    .setAuthor({ name: m.user?.tag ?? m.id, iconURL: m.user?.displayAvatarURL() })
    .addFields({ name: tt("Mitglied"), value: userLine(m.user), inline: true }, { name: tt("Beigetreten"), value: m.joinedAt ? ts(m.joinedAt) : tt("unbekannt"), inline: true });
  if (roles) e.addFields({ name: tt("Rollen"), value: cut(roles, 1000) });
  await send("memberLeave", e);
}

export async function onMemberUpdate(o: GuildMember | PartialGuildMember, n: GuildMember) {
  if (!sameGuild(n.guild)) return;
  const author = { name: n.user.tag, iconURL: n.user.displayAvatarURL() };

  if (!o.partial && o.nickname !== n.nickname && isOn("nicknameChange")) {
    await send("nicknameChange", new EmbedBuilder().setColor(C.blue).setTitle(tt("🏷️ Spitzname geändert")).setAuthor(author)
      .addFields({ name: tt("Mitglied"), value: userLine(n.user) }, { name: tt("Vorher"), value: o.nickname ?? "_(keiner)_", inline: true }, { name: tt("Nachher"), value: n.nickname ?? "_(keiner)_", inline: true }));
  }

  if (!o.partial && isOn("memberRoles")) {
    const added = n.roles.cache.filter((r) => !o.roles.cache.has(r.id));
    const removed = o.roles.cache.filter((r) => !n.roles.cache.has(r.id));
    if (added.size || removed.size) {
      const who = await auditEntry(n.guild, AuditLogEvent.MemberRoleUpdate, n.id, 10_000);
      const e = new EmbedBuilder().setColor(C.purple).setTitle(tt("🎭 Rollen geändert")).setAuthor(author).addFields({ name: tt("Mitglied"), value: userLine(n.user) });
      if (added.size) e.addFields({ name: tt("➕ Hinzugefügt"), value: cut(added.map((r) => `<@&${r.id}>`).join(" ")), inline: true });
      if (removed.size) e.addFields({ name: tt("➖ Entfernt"), value: cut(removed.map((r) => `<@&${r.id}>`).join(" ")), inline: true });
      if (who) e.addFields({ name: tt("Von"), value: who.executor });
      await send("memberRoles", e);
    }
  }

  const before = o.partial ? null : o.communicationDisabledUntilTimestamp;
  const after = n.communicationDisabledUntilTimestamp;
  const wasMuted = !!before && before > Date.now();
  const isMuted = !!after && after > Date.now();
  if (!o.partial && isMuted && before !== after && isOn("memberTimeout")) {
    const who = await auditEntry(n.guild, AuditLogEvent.MemberUpdate, n.id);
    await send("memberTimeout", new EmbedBuilder().setColor(C.orange).setTitle(tt("🔇 Mitglied stummgeschaltet")).setAuthor(author)
      .addFields({ name: tt("Mitglied"), value: userLine(n.user), inline: true }, { name: tt("Bis"), value: ts(after!), inline: true },
        { name: tt("Von"), value: who?.executor ?? tt("unbekannt"), inline: true }, { name: tt("Grund"), value: cut(who?.reason, 500) || "–" }));
  } else if (!o.partial && wasMuted && !isMuted && isOn("memberTimeoutRemove")) {
    const who = await auditEntry(n.guild, AuditLogEvent.MemberUpdate, n.id);
    await send("memberTimeoutRemove", new EmbedBuilder().setColor(C.green).setTitle(tt("🔊 Stummschaltung aufgehoben")).setAuthor(author)
      .addFields({ name: tt("Mitglied"), value: userLine(n.user), inline: true }, { name: tt("Von"), value: who?.executor ?? tt("unbekannt"), inline: true }));
  }
}

export async function onUserUpdate(o: User | PartialUser, n: User) {
  if (!isOn("userUpdate") || o.partial) return;
  const g = ctx.client?.guilds.cache.get(guildId() ?? "");
  if (!g?.members.cache.has(n.id)) return;
  const changes: { name: string; value: string; inline?: boolean }[] = [];
  if (o.username !== n.username) changes.push({ name: tt("Benutzername"), value: `\`${o.username}\` → \`${n.username}\`` });
  if (o.globalName !== n.globalName) changes.push({ name: tt("Anzeigename"), value: `${o.globalName ?? "_(keiner)_"} → ${n.globalName ?? "_(keiner)_"}` });
  const avatarChanged = o.avatar !== n.avatar;
  if (avatarChanged) changes.push({ name: "Avatar", value: tt("geändert (neues Bild rechts)") });
  if (!changes.length) return;
  const e = new EmbedBuilder().setColor(C.blue).setTitle(tt("👤 Benutzer aktualisiert")).setAuthor({ name: n.tag, iconURL: n.displayAvatarURL() })
    .addFields({ name: tt("Mitglied"), value: userLine(n) }, ...changes);
  if (avatarChanged) e.setThumbnail(n.displayAvatarURL({ size: 256 }));
  await send("userUpdate", e);
}

export async function onBanAdd(b: GuildBan) {
  if (!sameGuild(b.guild)) return;
  const who = await auditEntry(b.guild, AuditLogEvent.MemberBanAdd, b.user.id);
  const reason = cut(who?.reason ?? b.reason, 500) || "–";
  const author = { name: b.user.tag, iconURL: b.user.displayAvatarURL() };
  await send("memberBan", new EmbedBuilder().setColor(C.red).setTitle(tt("🔨 Mitglied gebannt")).setAuthor(author).addFields({ name: tt("Mitglied"), value: userLine(b.user) }));
  await send("modBan", new EmbedBuilder().setColor(C.red).setTitle(tt("🔨 Moderations-Bann")).setAuthor(author).setThumbnail(b.user.displayAvatarURL({ size: 128 }))
    .addFields({ name: tt("Mitglied"), value: userLine(b.user), inline: true }, { name: tt("Von"), value: who?.executor ?? tt("unbekannt"), inline: true }, { name: tt("Grund"), value: reason }));
}

export async function onBanRemove(b: GuildBan) {
  if (!sameGuild(b.guild)) return;
  const who = await auditEntry(b.guild, AuditLogEvent.MemberBanRemove, b.user.id);
  const author = { name: b.user.tag, iconURL: b.user.displayAvatarURL() };
  await send("memberUnban", new EmbedBuilder().setColor(C.green).setTitle(tt("🕊️ Mitglied entbannt")).setAuthor(author).addFields({ name: tt("Mitglied"), value: userLine(b.user) }));
  await send("modUnban", new EmbedBuilder().setColor(C.green).setTitle(tt("🕊️ Moderations-Entbannung")).setAuthor(author)
    .addFields({ name: tt("Mitglied"), value: userLine(b.user), inline: true }, { name: tt("Von"), value: who?.executor ?? tt("unbekannt"), inline: true }, { name: tt("Grund"), value: cut(who?.reason, 500) || "–" }));
}

// ───────────── Rollen ─────────────

const roleWho = async (r: Role, type: AuditLogEvent) => (await auditEntry(r.guild, type, r.id))?.executor ?? tt("unbekannt");

export async function onRoleCreate(r: Role) {
  if (!sameGuild(r.guild) || !isOn("roleCreate")) return;
  await send("roleCreate", new EmbedBuilder().setColor(r.color || C.green).setTitle(tt("➕ Rolle erstellt"))
    .addFields({ name: tt("Rolle"), value: `<@&${r.id}> · \`${r.name}\``, inline: true }, { name: tt("Von"), value: await roleWho(r, AuditLogEvent.RoleCreate), inline: true }));
}

export async function onRoleDelete(r: Role) {
  if (!sameGuild(r.guild) || !isOn("roleDelete")) return;
  await send("roleDelete", new EmbedBuilder().setColor(C.red).setTitle(tt("➖ Rolle gelöscht"))
    .addFields({ name: tt("Rolle"), value: `\`${r.name}\``, inline: true }, { name: tt("Von"), value: await roleWho(r, AuditLogEvent.RoleDelete), inline: true }));
}

export async function onRoleUpdate(o: Role, n: Role) {
  if (!sameGuild(n.guild) || !isOn("roleUpdate")) return;
  const changes: string[] = [];
  if (o.name !== n.name) changes.push(`**Name:** \`${o.name}\` → \`${n.name}\``);
  if (o.color !== n.color) changes.push(tt("**Farbe:** `{0}` → `{1}`", o.hexColor, n.hexColor));
  if (o.hoist !== n.hoist) changes.push(tt("**Getrennt anzeigen:** {0}", n.hoist ? "an" : "aus"));
  if (o.mentionable !== n.mentionable) changes.push(tt("**Erwähnbar:** {0}", n.mentionable ? "ja" : "nein"));
  if (o.permissions.bitfield !== n.permissions.bitfield) {
    const added = n.permissions.toArray().filter((p) => !o.permissions.has(p));
    const removed = o.permissions.toArray().filter((p) => !n.permissions.has(p));
    if (added.length) changes.push(tt("**Rechte ➕** {0}", added.map(permissionNameDe).join(", ")));
    if (removed.length) changes.push(tt("**Rechte ➖** {0}", removed.map(permissionNameDe).join(", ")));
  }
  if (!changes.length) return; // nur Position verschoben o. Ä.
  await send("roleUpdate", new EmbedBuilder().setColor(n.color || C.purple).setTitle(tt("🎭 Rolle aktualisiert")).setDescription(cut(changes.join("\n"), 3500))
    .addFields({ name: tt("Rolle"), value: `<@&${n.id}>`, inline: true }, { name: tt("Von"), value: await roleWho(n, AuditLogEvent.RoleUpdate), inline: true }));
}

// ───────────── Sprachkanäle ─────────────

export async function onVoiceState(o: VoiceState, n: VoiceState) {
  if (!sameGuild(n.guild) || o.channelId === n.channelId) return;
  const member = n.member ?? o.member;
  if (!member || (member.user.bot && cfg("serverLog").ignoreBots)) return;
  const author = { name: member.user.tag, iconURL: member.user.displayAvatarURL() };
  if (!o.channelId && n.channelId) {
    await send("voiceJoin", new EmbedBuilder().setColor(C.green).setAuthor(author).setDescription(tt("🔊 {0} ist <#{1}> beigetreten.", userLine(member.user), n.channelId)), { channelId: n.channelId, parentId: n.channel?.parentId });
  } else if (o.channelId && !n.channelId) {
    await send("voiceLeave", new EmbedBuilder().setColor(C.gray).setAuthor(author).setDescription(tt("🔇 {0} hat <#{1}> verlassen.", userLine(member.user), o.channelId)), { channelId: o.channelId, parentId: o.channel?.parentId });
  } else {
    await send("voiceMove", new EmbedBuilder().setColor(C.blue).setAuthor(author).setDescription(`↔️ ${userLine(member.user)}: <#${o.channelId}> → <#${n.channelId}>`), { channelId: n.channelId, parentId: n.channel?.parentId });
  }
}

// ───────────── Server & Emojis ─────────────

export async function onGuildUpdate(o: Guild, n: Guild) {
  if (!sameGuild(n) || !isOn("guildUpdate")) return;
  const changes: string[] = [];
  if (o.name !== n.name) changes.push(`**Name:** \`${o.name}\` → \`${n.name}\``);
  if (o.icon !== n.icon) changes.push(tt("**Server-Icon** geändert"));
  if (o.banner !== n.banner) changes.push(tt("**Banner** geändert"));
  if (o.description !== n.description) changes.push(tt("**Beschreibung:** {0}", cut(n.description, 300) || "_(leer)_"));
  if (o.verificationLevel !== n.verificationLevel) changes.push(tt("**Verifizierungsstufe:** {0} → {1}", o.verificationLevel, n.verificationLevel));
  if (o.systemChannelId !== n.systemChannelId) changes.push(tt("**Systemkanal:** {0}", n.systemChannelId ? `<#${n.systemChannelId}>` : "keiner"));
  if (o.afkChannelId !== n.afkChannelId) changes.push(tt("**AFK-Kanal:** {0}", n.afkChannelId ? `<#${n.afkChannelId}>` : tt("keiner")));
  if (o.vanityURLCode !== n.vanityURLCode) changes.push(tt("**Vanity-Link:** {0}", n.vanityURLCode ?? "keiner"));
  if (!changes.length) return;
  const who = await auditEntry(n, AuditLogEvent.GuildUpdate, n.id);
  const e = new EmbedBuilder().setColor(C.blue).setTitle(tt("🛠️ Server bearbeitet")).setDescription(changes.join("\n")).addFields({ name: tt("Von"), value: who?.executor ?? tt("unbekannt") });
  if (n.icon) e.setThumbnail(n.iconURL({ size: 128 }));
  await send("guildUpdate", e);
}

export async function onEmoji(kind: "create" | "delete" | "update", e: GuildEmoji, old?: GuildEmoji) {
  if (!sameGuild(e.guild) || !isOn("emojisUpdate")) return;
  const title = { create: tt("😀 Emoji hinzugefügt"), delete: tt("🗑️ Emoji entfernt"), update: tt("✏️ Emoji umbenannt") }[kind];
  const value = kind === "update" ? `\`:${old?.name}:\` → \`:${e.name}:\`` : `\`:${e.name}:\``;
  const embed = new EmbedBuilder().setColor(kind === "delete" ? C.red : C.green).setTitle(title).setDescription(value).setThumbnail(e.imageURL({ size: 64 }));
  await send("emojisUpdate", embed);
}

// ───────────── Kanäle ─────────────

const kindOf = (c: { type: number }) => ({ 0: tt("Textkanal"), 2: tt("Sprachkanal"), 4: tt("Kategorie"), 5: tt("Ankündigungen"), 13: tt("Bühne"), 15: "Forum" } as Record<number, string>)[c.type] ?? tt("Kanal");

export async function onChannelCreate(c: NonThreadGuildBasedChannel) {
  if (!sameGuild(c.guild) || !isOn("channelCreate") || botManaged(c)) return;
  if (tempArea(c)) return;
  const who = await auditEntry(c.guild, AuditLogEvent.ChannelCreate, c.id);
  if (who && who.executorId === ctx.client?.user?.id) return; // vom Bot selbst angelegt (Tickets, temporäre Kanäle)
  await send("channelCreate", new EmbedBuilder().setColor(C.green).setTitle(tt("➕ {0} erstellt", kindOf(c)))
    .addFields({ name: tt("Kanal"), value: `<#${c.id}> · \`${c.name}\``, inline: true }, { name: tt("Von"), value: who?.executor ?? tt("unbekannt"), inline: true }), { channelId: c.id, parentId: c.parentId });
}

export async function onChannelDelete(c: DMChannel | NonThreadGuildBasedChannel) {
  if (c.isDMBased() || !sameGuild(c.guild) || !isOn("channelDelete") || botManaged(c)) return;
  if (tempArea(c)) return;
  const who = await auditEntry(c.guild, AuditLogEvent.ChannelDelete, c.id);
  if (who && who.executorId === ctx.client?.user?.id) return;
  await send("channelDelete", new EmbedBuilder().setColor(C.red).setTitle(tt("➖ {0} gelöscht", kindOf(c)))
    .addFields({ name: tt("Kanal"), value: `\`${c.name}\``, inline: true }, { name: tt("Von"), value: who?.executor ?? tt("unbekannt"), inline: true }), { channelId: c.id, parentId: c.parentId });
}

export async function onChannelUpdate(o: DMChannel | NonThreadGuildBasedChannel, n: DMChannel | NonThreadGuildBasedChannel) {
  if (o.isDMBased() || n.isDMBased() || !sameGuild(n.guild) || !isOn("channelUpdate") || botManaged(n)) return;
  const a = o as GuildChannel, b = n as GuildChannel;
  const changes: string[] = [];
  if (a.name !== b.name) changes.push(`**Name:** \`${a.name}\` → \`${b.name}\``);
  if (a.parentId !== b.parentId) changes.push(tt("**Kategorie:** {0} → {1}", a.parentId ? `<#${a.parentId}>` : "keine", b.parentId ? `<#${b.parentId}>` : "keine"));
  const topicA = "topic" in a ? (a as { topic: string | null }).topic : null, topicB = "topic" in b ? (b as { topic: string | null }).topic : null;
  if (topicA !== topicB) changes.push(tt("**Thema:** {0}", cut(topicB, 300) || "_(leer)_"));
  const nsfwA = "nsfw" in a ? (a as { nsfw: boolean }).nsfw : false, nsfwB = "nsfw" in b ? (b as { nsfw: boolean }).nsfw : false;
  if (nsfwA !== nsfwB) changes.push(`**NSFW:** ${nsfwB ? "an" : "aus"}`);
  const slowA = "rateLimitPerUser" in a ? (a as { rateLimitPerUser: number | null }).rateLimitPerUser : null, slowB = "rateLimitPerUser" in b ? (b as { rateLimitPerUser: number | null }).rateLimitPerUser : null;
  if (slowA !== slowB) changes.push(`**Slowmode:** ${slowB ? `${slowB} s` : "aus"}`);
  const permsA = JSON.stringify(a.permissionOverwrites.cache.map((p) => [p.id, p.allow.bitfield.toString(), p.deny.bitfield.toString()]).sort());
  const permsB = JSON.stringify(b.permissionOverwrites.cache.map((p) => [p.id, p.allow.bitfield.toString(), p.deny.bitfield.toString()]).sort());
  if (permsA !== permsB) changes.push(tt("**Berechtigungen** geändert"));
  if (!changes.length) return;
  const who = await auditEntry(b.guild, AuditLogEvent.ChannelUpdate, b.id);
  await send("channelUpdate", new EmbedBuilder().setColor(C.blue).setTitle(`✏️ ${kindOf(b)} aktualisiert`).setDescription(cut(changes.join("\n"), 3500))
    .addFields({ name: tt("Kanal"), value: `<#${b.id}>`, inline: true }, { name: tt("Von"), value: who?.executor ?? tt("unbekannt"), inline: true }), { channelId: b.id, parentId: b.parentId });
}

/** Temporäre Sprachkanäle entstehen und verschwinden laufend – Sprachkanäle in deren Kategorien nicht protokollieren. */
function tempArea(c: { type: number; parentId: string | null }) {
  if (!enabled("tempChannels") || c.type !== 2 || !c.parentId) return false;
  const g = ctx.client?.guilds.cache.get(guildId() ?? "");
  return cfg("tempChannels").hubs.some((h) => h.categoryId === c.parentId || g?.channels.cache.get(h.hubChannelId)?.parentId === c.parentId);
}
