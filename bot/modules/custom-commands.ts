import { createHash } from "node:crypto";
import { t } from "@/lib/i18n";
import { EmbedBuilder, MessageFlags, SlashCommandBuilder, type ChatInputCommandInteraction, type GuildMember } from "discord.js";
import { db } from "@/lib/server/db";
import { fillTemplate } from "@/lib/bot/modules";
import { RESERVED_COMMANDS } from "@/lib/bot/reserved-commands";
import { recordError } from "@/lib/server/events";
import { getGuild } from "../context";
import { COMMANDS } from "../commands";
import { hex } from "./common";
import { enabled } from "./state";
import { AI_COMMAND, aiCommandEnabled } from "./ai";
import { SUGGEST_COMMAND, suggestCommandEnabled } from "./suggestions";

let lastHash = "";

/** Registriert eingebaute + eigene Slash-Befehle am Server – nur wenn sich etwas geändert hat. */
export async function syncCommands(force = false) {
  const g = await getGuild();
  if (!g) return t("kein Server");
  const custom = enabled("customCommands") ? await db.customCommand.findMany({ where: { enabled: true }, orderBy: { name: "asc" } }) : [];
  const body = [
    ...COMMANDS,
    ...(aiCommandEnabled() ? [AI_COMMAND] : []),
    ...(suggestCommandEnabled() ? [SUGGEST_COMMAND] : []),
    ...custom
      .filter((c) => !(RESERVED_COMMANDS as readonly string[]).includes(c.name))
      .map((c) => new SlashCommandBuilder().setName(c.name).setDescription(c.description.slice(0, 100)).setDMPermission(false).toJSON()),
  ];
  const hash = createHash("sha1").update(JSON.stringify(body)).digest("hex");
  if (!force && hash === lastHash) return t("unverändert");
  await g.commands.set(body);
  lastHash = hash;
  return t("{0} Befehle registriert ({1} eigene)", body.length, custom.length);
}

export async function handle(i: ChatInputCommandInteraction) {
  if (!enabled("customCommands")) return false;
  const c = await db.customCommand.findUnique({ where: { name: i.commandName } });
  if (!c || !c.enabled) return false;
  const member = i.member as GuildMember | null;
  if (c.allowedRoleIds.length && !c.allowedRoleIds.some((r) => member?.roles.cache.has(r))) {
    await i.reply({ content: t("Dieser Befehl ist nur für bestimmte Rollen freigegeben."), flags: MessageFlags.Ephemeral });
    return true;
  }
  const vars = {
    user: `<@${i.user.id}>`, username: i.user.globalName ?? i.user.username, server: i.guild?.name ?? "",
    channel: `<#${i.channelId}>`, memberCount: i.guild?.memberCount ?? 0,
  };
  const text = fillTemplate(c.response, vars);
  const flags = c.ephemeral ? MessageFlags.Ephemeral : undefined;
  if (c.embed) {
    const e = new EmbedBuilder().setColor(hex(c.color)).setDescription(text.slice(0, 4000));
    if (c.embedTitle) e.setTitle(fillTemplate(c.embedTitle, vars).slice(0, 256));
    await i.reply({ embeds: [e], flags, allowedMentions: { parse: [] } });
  } else {
    await i.reply({ content: text.slice(0, 2000), flags, allowedMentions: { parse: [] } });
  }
  await db.customCommand.update({ where: { id: c.id }, data: { uses: { increment: 1 } } }).catch((e) => recordError("bot", e, "Befehlszähler"));
  return true;
}
