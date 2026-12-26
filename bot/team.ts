import { EmbedBuilder, type AutocompleteInteraction, type ChatInputCommandInteraction, type GuildMember } from "discord.js";
import { t as tt } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { enqueueDiscord } from "@/lib/server/notify";
import { eventsInRange } from "@/lib/server/queries";
import { LABELS, displayName } from "@/lib/format";
import { COLORS, appUrl, ctx, reloadSettings, settings } from "./context";
import { hasPerm, isGuildAdmin, linkedUser, memberHasRole, type LinkedUser } from "./perms";
import { publishPanel } from "./tickets";

const ts = (d: Date, style: "f" | "R" | "d" | "t" = "f") => `<t:${Math.floor(d.getTime() / 1000)}:${style}>`;

/** Team-Befehle: verknüpftes Konto mit Berechtigung ODER Discord-Teamrolle (nur lesend). */
async function requireTeam(i: ChatInputCommandInteraction, perm: Parameters<typeof hasPerm>[1]): Promise<LinkedUser | null | false> {
  const linked = await linkedUser(i.user.id);
  if (hasPerm(linked, perm)) return linked;
  if (memberHasRole(i.member as GuildMember, settings().teamRoleIds)) return null;
  await i.reply({ content: tt("Dieser Befehl ist dem Team vorbehalten. Verknüpfe dein Discord-Konto im Team-Dashboard-Profil."), ephemeral: true });
  return false;
}

export async function terminCommand(i: ChatInputCommandInteraction) {
  if ((await requireTeam(i, "calendar.view")) === false) return;
  const days = i.options.getInteger("days") ?? 7;
  const from = new Date();
  const linked = await linkedUser(i.user.id);
  const events = (await eventsInRange(linked?.id ?? "-", from, new Date(Date.now() + days * 86_400_000)))
    .filter((e) => e.status !== "CANCELLED" && e.occurrenceStart >= from)
    .sort((a, b) => a.occurrenceStart.getTime() - b.occurrenceStart.getTime())
    .slice(0, 15);
  const embed = new EmbedBuilder().setTitle(tt("📅 Termine der nächsten {0} Tage", days)).setColor(COLORS.brand)
    .setDescription(events.length ? events.map((e) => `**${e.title}**\n${ts(e.occurrenceStart)} · ${LABELS.eventCategory[e.category]}${e.location ? ` · ${e.location}` : ""}`).join("\n\n").slice(0, 4000) : tt("Keine Termine geplant."))
    .setURL(`${appUrl()}/calendar`);
  await i.reply({ embeds: [embed], ephemeral: true });
}

export async function teamCommand(i: ChatInputCommandInteraction) {
  if ((await requireTeam(i, "team.view")) === false) return;
  const roles = await db.role.findMany({ orderBy: { position: "desc" }, include: { users: { where: { status: "ACTIVE", member: { status: { not: "LEFT" } } }, orderBy: { username: "asc" } } } });
  const embed = new EmbedBuilder().setTitle("👥 Team").setColor(COLORS.brand);
  for (const r of roles.filter((r) => r.users.length && !["Bewerber", "Applicant"].includes(r.name)).slice(0, 25)) {
    embed.addFields({ name: `${r.name} (${r.users.length})`, value: r.users.map((u) => (u.discordId ? `<@${u.discordId}>` : displayName(u))).join(", ").slice(0, 1024) });
  }
  await i.reply({ embeds: [embed], ephemeral: true, allowedMentions: { parse: [] } });
}

export async function teamInfoCommand(i: ChatInputCommandInteraction) {
  if ((await requireTeam(i, "team.view")) === false) return;
  const target = i.options.getUser("user", true);
  const u = await db.user.findUnique({ where: { discordId: target.id }, include: { role: true, member: { include: { department: true } } } });
  if (!u) return i.reply({ content: tt("Dieser Nutzer ist keinem Dashboard-Konto zugeordnet."), ephemeral: true });
  const now = new Date();
  const [openTasks, openTickets, absence] = await Promise.all([
    db.task.count({ where: { assigneeId: u.id, status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } } }),
    db.ticket.count({ where: { assigneeId: u.id, status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } } }),
    db.absence.findFirst({ where: { userId: u.id, status: "APPROVED", startDate: { lte: now }, endDate: { gte: now } } }),
  ]);
  const embed = new EmbedBuilder().setTitle(displayName(u)).setColor(parseInt(u.role.color.slice(1), 16) || COLORS.brand).setThumbnail(target.displayAvatarURL({ size: 128 }))
    .addFields(
      { name: tt("Rolle"), value: u.role.name, inline: true },
      { name: tt("Abteilung"), value: u.member?.department?.name ?? "—", inline: true },
      { name: "Status", value: absence ? tt("Abwesend bis {0}", ts(absence.endDate, "d")) : u.member ? LABELS.memberStatus[u.member.status] : "—", inline: true },
      { name: tt("Im Team seit"), value: u.member ? ts(u.member.joinedAt, "d") : "—", inline: true },
      { name: tt("Offene Aufgaben"), value: String(openTasks), inline: true },
      { name: tt("Offene Tickets"), value: String(openTickets), inline: true },
    );
  await i.reply({ embeds: [embed], ephemeral: true });
}

export async function taskCommand(i: ChatInputCommandInteraction) {
  const sub = i.options.getSubcommand();
  const linked = await linkedUser(i.user.id);
  if (!linked) return i.reply({ content: tt("Verknüpfe zuerst dein Discord-Konto im Team-Dashboard-Profil."), ephemeral: true });
  if (sub === "list") {
    if (!hasPerm(linked, "tasks.view")) return i.reply({ content: tt("Keine Berechtigung."), ephemeral: true });
    const tasks = await db.task.findMany({ where: { assigneeId: linked.id, status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } }, orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }], take: 15 });
    const embed = new EmbedBuilder().setTitle(tt("✅ Deine offenen Aufgaben")).setColor(COLORS.brand).setURL(`${appUrl()}/tasks?scope=mine`)
      .setDescription(tasks.length ? tasks.map((t) => `**${t.title}** · ${LABELS.taskStatus[t.status]} · ${LABELS.priority[t.priority]}${t.dueAt ? tt(" · fällig {0}", ts(t.dueAt, "R")) : ""}`).join("\n").slice(0, 4000) : tt("Keine offenen Aufgaben 🎉"));
    return i.reply({ embeds: [embed], ephemeral: true });
  }
  if (sub === "create") {
    if (!hasPerm(linked, "tasks.create")) return i.reply({ content: tt("Keine Berechtigung zum Erstellen von Aufgaben."), ephemeral: true });
    const who = i.options.getUser("assignee");
    const assignee = who ? await db.user.findUnique({ where: { discordId: who.id } }) : null;
    if (who && (!assignee || assignee.status !== "ACTIVE")) return i.reply({ content: tt("Die verantwortliche Person hat kein aktives, verknüpftes Dashboard-Konto."), ephemeral: true });
    const last = await db.task.findFirst({ where: { status: "OPEN" }, orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });
    const task = await db.$transaction(async (tx) => {
      const t = await tx.task.create({ data: { title: i.options.getString("title", true), priority: (i.options.getString("priority") as never) ?? "NORMAL", creatorId: linked.id, assigneeId: assignee?.id ?? null, sortOrder: (last?.sortOrder ?? 0) + 1000 } });
      await recordEvent({ type: "task_created", category: "tasks", module: "Aufgaben", actor: { id: linked.id, label: linked.label }, source: "DISCORD", summary: tt("Aufgabe „{0}“ erstellt", t.title), fields: [{ name: tt("Aufgabe"), value: t.title }], audit: { action: "create", entityType: "Task", entityId: t.id } }, tx);
      if (assignee && assignee.id !== linked.id) await tx.notification.create({ data: { userId: assignee.id, type: "task", title: tt("Neue Aufgabe: {0}", t.title), link: `/tasks?task=${t.id}` } });
      return t;
    });
    if (assignee && assignee.id !== linked.id) await enqueueDiscord("task.assigned", { taskId: task.id }, `task-assign:${task.id}:${assignee.id}`);
    return i.reply({ content: tt("Aufgabe „{0}“ erstellt{1}.", task.title, assignee ? tt(" und {0} zugewiesen", displayName(assignee)) : ""), ephemeral: true });
  }
  if (sub === "done") {
    const id = i.options.getString("task", true);
    const t = await db.task.findUnique({ where: { id } });
    if (!t || (t.assigneeId !== linked.id && t.creatorId !== linked.id && !hasPerm(linked, "tasks.manage"))) return i.reply({ content: tt("Aufgabe nicht gefunden oder keine Berechtigung."), ephemeral: true });
    await db.$transaction(async (tx) => {
      await tx.task.update({ where: { id }, data: { status: "DONE", progress: 100, completedAt: new Date() } });
      await recordEvent({ type: "task_completed", category: "tasks", module: "Aufgaben", actor: { id: linked.id, label: linked.label }, source: "DISCORD", severity: "SUCCESS", summary: tt("Aufgabe „{0}“ erledigt", t.title), fields: [{ name: tt("Aufgabe"), value: t.title }], audit: { action: "complete", entityType: "Task", entityId: id } }, tx);
    });
    return i.reply({ content: tt("✅ „{0}“ als erledigt markiert.", t.title), ephemeral: true });
  }
}

export async function taskAutocomplete(i: AutocompleteInteraction) {
  const linked = await linkedUser(i.user.id);
  if (!linked) return i.respond([]);
  const q = String(i.options.getFocused() ?? "");
  const tasks = await db.task.findMany({ where: { assigneeId: linked.id, status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] }, ...(q ? { title: { contains: q } } : {}) }, take: 25, orderBy: { updatedAt: "desc" } });
  await i.respond(tasks.map((t) => ({ name: t.title.slice(0, 100), value: t.id })));
}

export async function systemStatusCommand(i: ChatInputCommandInteraction) {
  if ((await requireTeam(i, "dashboard.view")) === false) return;
  const [dbOk, worker, pendingOutbox, pendingReports, openTickets] = await Promise.all([
    db.$queryRaw`SELECT 1`.then(() => true).catch(() => false),
    db.setting.findUnique({ where: { key: "worker" } }),
    db.discordOutbox.count({ where: { status: { in: ["PENDING", "FAILED"] } } }),
    db.webhookQueue.count({ where: { status: { in: ["PENDING", "FAILED"] } } }),
    db.ticket.count({ where: { status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } } }),
  ]);
  const beat = (worker?.value as { heartbeat?: string } | null)?.heartbeat;
  const workerOk = !!beat && Date.now() - new Date(beat).getTime() < 120_000;
  const embed = new EmbedBuilder().setTitle(tt("🩺 Systemstatus")).setColor(dbOk && workerOk ? COLORS.success : COLORS.warning).addFields(
    { name: tt("Datenbank"), value: dbOk ? "🟢 erreichbar" : tt("🔴 Fehler"), inline: true },
    { name: "Bot", value: `🟢 online · ${ctx.client!.ws.ping} ms`, inline: true },
    { name: "Worker", value: workerOk ? tt("🟢 läuft") : tt("🟠 kein Heartbeat"), inline: true },
    { name: tt("Discord-Aufträge offen"), value: String(pendingOutbox), inline: true },
    { name: tt("Reports offen"), value: String(pendingReports), inline: true },
    { name: tt("Offene Tickets"), value: String(openTickets), inline: true },
  ).setTimestamp();
  await i.reply({ embeds: [embed], ephemeral: true });
}

export async function setupCommand(i: ChatInputCommandInteraction) {
  const linked = await linkedUser(i.user.id);
  if (!hasPerm(linked, "discord.manage") && !hasPerm(linked, "bot.configure") && !isGuildAdmin(i.member as GuildMember)) return i.reply({ content: tt("Nur Administratoren können den Bot einrichten."), ephemeral: true });
  const sub = i.options.getSubcommand();
  const actor = linked ? { id: linked.id, label: linked.label } : { id: null, label: i.user.username };
  if (sub === "panel") {
    await i.deferReply({ ephemeral: true });
    await publishPanel(i.channelId);
    await recordEvent({ type: "panel_published", category: "bot", module: "Discord", actor, source: "DISCORD", summary: tt("Ticketpanel per /setup veröffentlicht"), audit: { action: "publish", entityType: "DiscordSettings" } });
    return i.editReply(tt("Ticketpanel veröffentlicht."));
  }
  if (sub === "channel") {
    const key = i.options.getString("purpose", true) as "ticketLogChannelId";
    await db.discordSettings.update({ where: { id: "default" }, data: { [key]: i.channelId } });
    await reloadSettings();
    await recordEvent({ type: "discord_settings_changed", category: "bot", module: "Discord", actor, source: "DISCORD", summary: tt("Kanal für {0} per /setup festgelegt", key), audit: { action: "update", entityType: "DiscordSettings", newValue: { [key]: i.channelId } } });
    return i.reply({ content: tt("Kanal gespeichert."), ephemeral: true });
  }
  const s = await reloadSettings();
  const line = (ok: boolean, label: string) => `${ok ? "✅" : "⚠️"} ${label}`;
  await i.reply({
    ephemeral: true,
    embeds: [new EmbedBuilder().setTitle(tt("Bot-Einrichtung")).setColor(COLORS.brand).setURL(`${appUrl()}/discord/settings`).setDescription([
      line(!!s?.ticketCategoryId, tt("Kategorie für Ticketkanäle")), line(!!s?.panelMessageId, tt("Ticketpanel veröffentlicht")), line(!!s?.applicationChannelId, tt("Bewerbungskanal")),
      line(!!s?.transcriptChannelId || !!s?.ticketLogChannelId, tt("Transcript-/Log-Kanal")), line((s?.supportRoleIds.length ?? 0) > 0, tt("Support-Rollen")),
      line(!!s?.calendarChannelId, tt("Terminkanal")), line(!!linked, tt("Dein Discord-Konto ist mit dem Team-Dashboard verknüpft")),
    ].join("\n"))],
  });
}
