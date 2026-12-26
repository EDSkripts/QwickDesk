/** Deutsche Namen der Discord-Rechte (wie im Discord-Client), für Log-Meldungen. */
import { t } from "@/lib/i18n";
export const PERMISSION_NAMES_DE: Record<string, string> = {
  get CreateInstantInvite() { return t("Einladung erstellen"); }, get KickMembers() { return t("Mitglieder kicken"); }, get BanMembers() { return t("Mitglieder bannen"); }, Administrator: "Administrator",
  get ManageChannels() { return t("Kanäle verwalten"); }, get ManageGuild() { return t("Server verwalten"); }, get AddReactions() { return t("Reaktionen hinzufügen"); }, get ViewAuditLog() { return t("Audit-Log einsehen"); },
  get PrioritySpeaker() { return t("Very Important Speaker"); }, Stream: "Video", get ViewChannel() { return t("Kanäle ansehen"); }, get SendMessages() { return t("Nachrichten senden"); },
  get SendTTSMessages() { return t("Text-zu-Sprache-Nachrichten senden"); }, get ManageMessages() { return t("Nachrichten verwalten"); }, get EmbedLinks() { return t("Links einbetten"); }, get AttachFiles() { return t("Dateien anhängen"); },
  get ReadMessageHistory() { return t("Nachrichtenverlauf anzeigen"); }, get MentionEveryone() { return t("@everyone, @here und alle Rollen erwähnen"); }, get UseExternalEmojis() { return t("Externe Emojis verwenden"); },
  get ViewGuildInsights() { return t("Server-Einblicke anzeigen"); }, get Connect() { return t("Verbinden"); }, get Speak() { return t("Sprechen"); }, get MuteMembers() { return t("Mitglieder stummschalten"); }, get DeafenMembers() { return t("Ein- und Ausgabe von Mitgliedern deaktivieren"); },
  get MoveMembers() { return t("Mitglieder verschieben"); }, get UseVAD() { return t("Sprachaktivierung verwenden"); }, get ChangeNickname() { return t("Nickname ändern"); }, get ManageNicknames() { return t("Nicknames verwalten"); },
  get ManageRoles() { return t("Rollen verwalten"); }, get ManageWebhooks() { return t("WebHooks verwalten"); }, get ManageGuildExpressions() { return t("Ausdrücke verwalten"); }, get ManageEmojisAndStickers() { return t("Ausdrücke verwalten"); },
  get UseApplicationCommands() { return t("App-Befehle verwenden"); }, get RequestToSpeak() { return t("Redeanfrage"); }, get ManageEvents() { return t("Events verwalten"); }, get ManageThreads() { return t("Threads verwalten"); },
  get CreatePublicThreads() { return t("Öffentliche Threads erstellen"); }, get CreatePrivateThreads() { return t("Private Threads erstellen"); }, get UseExternalStickers() { return t("Externe Sticker verwenden"); },
  get SendMessagesInThreads() { return t("Nachrichten in Threads senden"); }, get UseEmbeddedActivities() { return t("Aktivitäten verwenden"); }, get ModerateMembers() { return t("Mitglieder im Timeout"); },
  get ViewCreatorMonetizationAnalytics() { return t("Monetarisierungsanalysen ansehen"); }, get UseSoundboard() { return t("Soundboard verwenden"); }, get CreateGuildExpressions() { return t("Ausdrücke erstellen"); },
  get CreateEvents() { return t("Events erstellen"); }, get UseExternalSounds() { return t("Externe Sounds verwenden"); }, get SendVoiceMessages() { return t("Sprachnachrichten senden"); }, get SendPolls() { return t("Umfragen erstellen"); },
  get UseExternalApps() { return t("Externe Apps verwenden"); }, get PinMessages() { return t("Nachrichten anpinnen"); }, get BypassSlowmode() { return t("Slowmode umgehen"); },
};
export const permissionNameDe = (p: string) => PERMISSION_NAMES_DE[p] ?? p;
