import "@/lib/i18n/register";
import { localize } from "./localize";
import { PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

/** Alle Slash-Befehle – Rechte werden zusätzlich bei jeder Ausführung serverseitig geprüft. */
export const COMMANDS = [
  new SlashCommandBuilder().setName("ticket").setDescription("Neues Support-Ticket eröffnen").setDMPermission(false),
  new SlashCommandBuilder().setName("ticket-close").setDescription("Aktuelles Ticket schließen").setDMPermission(false)
    .addStringOption((o) => o.setName("grund").setDescription("Grund für das Schließen").setMaxLength(300)),
  new SlashCommandBuilder().setName("ticket-claim").setDescription("Aktuelles Ticket übernehmen").setDMPermission(false),
  new SlashCommandBuilder().setName("ticket-add").setDescription("Nutzer zum Ticket hinzufügen").setDMPermission(false)
    .addUserOption((o) => o.setName("nutzer").setDescription("Nutzer").setRequired(true)),
  new SlashCommandBuilder().setName("ticket-remove").setDescription("Nutzer aus dem Ticket entfernen").setDMPermission(false)
    .addUserOption((o) => o.setName("nutzer").setDescription("Nutzer").setRequired(true)),
  new SlashCommandBuilder().setName("ticket-transcript").setDescription("Transcript des aktuellen Tickets abrufen").setDMPermission(false),
  new SlashCommandBuilder().setName("bewerbung").setDescription("Beim Team bewerben").setDMPermission(false),
  new SlashCommandBuilder().setName("bewerbung-status").setDescription("Status deiner Bewerbungen anzeigen"),
  new SlashCommandBuilder().setName("termin").setDescription("Anstehende Team-Termine anzeigen").setDMPermission(false)
    .addIntegerOption((o) => o.setName("tage").setDescription("Zeitraum in Tagen (Standard 7)").setMinValue(1).setMaxValue(60)),
  new SlashCommandBuilder().setName("team").setDescription("Teamübersicht nach Rollen").setDMPermission(false),
  new SlashCommandBuilder().setName("team-info").setDescription("Profil eines Teammitglieds").setDMPermission(false)
    .addUserOption((o) => o.setName("nutzer").setDescription("Teammitglied").setRequired(true)),
  new SlashCommandBuilder().setName("task").setDescription("Aufgaben verwalten").setDMPermission(false)
    .addSubcommand((s) => s.setName("liste").setDescription("Deine offenen Aufgaben"))
    .addSubcommand((s) => s.setName("erstellen").setDescription("Neue Aufgabe anlegen")
      .addStringOption((o) => o.setName("titel").setDescription("Titel").setRequired(true).setMinLength(2).setMaxLength(200))
      .addUserOption((o) => o.setName("verantwortlich").setDescription("Zuständige Person (verknüpftes Konto)"))
      .addStringOption((o) => o.setName("prioritaet").setDescription("Priorität").addChoices(
        { name: "Niedrig", value: "LOW" }, { name: "Normal", value: "NORMAL" }, { name: "Hoch", value: "HIGH" }, { name: "Dringend", value: "URGENT" })))
    .addSubcommand((s) => s.setName("erledigt").setDescription("Aufgabe als erledigt markieren")
      .addStringOption((o) => o.setName("aufgabe").setDescription("Aufgabe").setRequired(true).setAutocomplete(true))),
  new SlashCommandBuilder().setName("umfrage").setDescription("Umfrage erstellen").setDMPermission(false)
    .addStringOption((o) => o.setName("frage").setDescription("Die Frage").setRequired(true).setMaxLength(250))
    .addStringOption((o) => o.setName("antworten").setDescription("Antworten, getrennt mit ; (2–10)").setRequired(true).setMaxLength(900))
    .addIntegerOption((o) => o.setName("dauer").setDescription("Laufzeit in Stunden (0 = unbegrenzt, Standard 24)").setMinValue(0).setMaxValue(720))
    .addBooleanOption((o) => o.setName("mehrfach").setDescription("Mehrfachauswahl erlauben")),
  ...moderationCommands(),
  new SlashCommandBuilder().setName("invites").setDescription("Einladungs-Rangliste oder Einladungen eines Mitglieds").setDMPermission(false)
    .addUserOption((o) => o.setName("nutzer").setDescription("Mitglied")),
  new SlashCommandBuilder().setName("system-status").setDescription("Status von Dashboard, Bot und Worker").setDMPermission(false),
  new SlashCommandBuilder().setName("setup").setDescription("Bot-Einrichtung (Administratoren)").setDMPermission(false)
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand((s) => s.setName("panel").setDescription("Ticketpanel in diesem Kanal veröffentlichen"))
    .addSubcommand((s) => s.setName("info").setDescription("Konfigurationsstatus anzeigen"))
    .addSubcommand((s) => s.setName("kanal").setDescription("Diesen Kanal für einen Zweck festlegen")
      .addStringOption((o) => o.setName("zweck").setDescription("Zweck").setRequired(true).addChoices(
        { name: "Ticket-Log", value: "ticketLogChannelId" }, { name: "Transcripts", value: "transcriptChannelId" }, { name: "Bewerbungen", value: "applicationChannelId" },
        { name: "Termine", value: "calendarChannelId" }, { name: "Ankündigungen", value: "announcementChannelId" }, { name: "Team-Benachrichtigungen", value: "notificationChannelId" },
        { name: "Bot-Log", value: "logChannelId" }))),
].map((c) => localize(c.toJSON()));

function moderationCommands() {
  const P = PermissionFlagsBits;
  const base = (name: string, desc: string, perm: bigint) => new SlashCommandBuilder().setName(name).setDescription(desc).setDMPermission(false).setDefaultMemberPermissions(perm);
  return [
    base("warn", "Mitglied verwarnen", P.ModerateMembers)
      .addUserOption((o) => o.setName("nutzer").setDescription("Mitglied").setRequired(true))
      .addStringOption((o) => o.setName("grund").setDescription("Grund").setRequired(true).setMaxLength(400)),
    base("warnings", "Fallakte eines Mitglieds anzeigen", P.ModerateMembers)
      .addUserOption((o) => o.setName("nutzer").setDescription("Mitglied").setRequired(true)),
    base("timeout", "Mitglied in den Timeout schicken", P.ModerateMembers)
      .addUserOption((o) => o.setName("nutzer").setDescription("Mitglied").setRequired(true))
      .addIntegerOption((o) => o.setName("dauer").setDescription("Dauer in Minuten (max. 40320 = 28 Tage)").setRequired(true).setMinValue(1).setMaxValue(40320))
      .addStringOption((o) => o.setName("grund").setDescription("Grund").setMaxLength(400)),
    base("untimeout", "Timeout aufheben", P.ModerateMembers)
      .addUserOption((o) => o.setName("nutzer").setDescription("Mitglied").setRequired(true))
      .addStringOption((o) => o.setName("grund").setDescription("Grund").setMaxLength(400)),
    base("kick", "Mitglied kicken", P.KickMembers)
      .addUserOption((o) => o.setName("nutzer").setDescription("Mitglied").setRequired(true))
      .addStringOption((o) => o.setName("grund").setDescription("Grund").setMaxLength(400)),
    base("ban", "Mitglied bannen", P.BanMembers)
      .addUserOption((o) => o.setName("nutzer").setDescription("Mitglied").setRequired(true))
      .addStringOption((o) => o.setName("grund").setDescription("Grund").setMaxLength(400))
      .addIntegerOption((o) => o.setName("loeschen_tage").setDescription("Nachrichten der letzten X Tage löschen (0–7)").setMinValue(0).setMaxValue(7)),
    base("unban", "Bann aufheben", P.BanMembers)
      .addStringOption((o) => o.setName("nutzer_id").setDescription("Discord-Nutzer-ID").setRequired(true))
      .addStringOption((o) => o.setName("grund").setDescription("Grund").setMaxLength(400)),
    base("clear", "Nachrichten in diesem Kanal löschen", P.ManageMessages)
      .addIntegerOption((o) => o.setName("anzahl").setDescription("Anzahl (1–100)").setRequired(true).setMinValue(1).setMaxValue(100))
      .addUserOption((o) => o.setName("nutzer").setDescription("Nur Nachrichten dieses Mitglieds")),
    base("case", "Moderationsfall anzeigen", P.ModerateMembers)
      .addIntegerOption((o) => o.setName("nummer").setDescription("Fallnummer").setRequired(true).setMinValue(1)),
  ];
}
