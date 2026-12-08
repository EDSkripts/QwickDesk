import "./env";
import { REST, Routes } from "discord.js";
import { db } from "@/lib/server/db";
import { COMMANDS } from "./commands";
import { resolveToken } from "./context";

/** Registriert die Slash-Befehle für den konfigurierten Server (sofort verfügbar). */
async function main() {
  const token = await resolveToken();
  const settings = await db.discordSettings.findUnique({ where: { id: "default" } });
  const clientId = settings?.clientId ?? process.env.DISCORD_CLIENT_ID;
  const guildId = settings?.guildId ?? process.env.DISCORD_GUILD_ID;
  const missing = [!token && "DISCORD_BOT_TOKEN", !clientId && "DISCORD_CLIENT_ID", !guildId && "DISCORD_GUILD_ID"].filter(Boolean);
  if (missing.length) {
    console.error(`Fehlende Konfiguration: ${missing.join(", ")} (in .env oder unter Discord → Einstellungen)`);
    process.exit(1);
  }
  const rest = new REST({ version: "10" }).setToken(token!);
  const res = (await rest.put(Routes.applicationGuildCommands(clientId!, guildId!), { body: COMMANDS })) as unknown[];
  console.log(`✔ ${res.length} Slash-Befehle für Server ${guildId} registriert.`);
  await db.$disconnect();
}
main().catch(async (e) => {
  console.error("Registrierung fehlgeschlagen:", e instanceof Error ? e.message : e);
  await db.$disconnect();
  process.exit(1);
});
