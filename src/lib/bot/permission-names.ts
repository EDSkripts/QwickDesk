/** Deutsche Namen der Discord-Rechte (wie im Discord-Client), für Log-Meldungen. */
export const PERMISSION_NAMES_DE: Record<string, string> = {
  CreateInstantInvite: "Einladung erstellen", KickMembers: "Mitglieder kicken", BanMembers: "Mitglieder bannen", Administrator: "Administrator",
  ManageChannels: "Kanäle verwalten", ManageGuild: "Server verwalten", AddReactions: "Reaktionen hinzufügen", ViewAuditLog: "Audit-Log einsehen",
  PrioritySpeaker: "Very Important Speaker", Stream: "Video", ViewChannel: "Kanäle ansehen", SendMessages: "Nachrichten senden",
  SendTTSMessages: "Text-zu-Sprache-Nachrichten senden", ManageMessages: "Nachrichten verwalten", EmbedLinks: "Links einbetten", AttachFiles: "Dateien anhängen",
  ReadMessageHistory: "Nachrichtenverlauf anzeigen", MentionEveryone: "@everyone, @here und alle Rollen erwähnen", UseExternalEmojis: "Externe Emojis verwenden",
  ViewGuildInsights: "Server-Einblicke anzeigen", Connect: "Verbinden", Speak: "Sprechen", MuteMembers: "Mitglieder stummschalten", DeafenMembers: "Ein- und Ausgabe von Mitgliedern deaktivieren",
  MoveMembers: "Mitglieder verschieben", UseVAD: "Sprachaktivierung verwenden", ChangeNickname: "Nickname ändern", ManageNicknames: "Nicknames verwalten",
  ManageRoles: "Rollen verwalten", ManageWebhooks: "WebHooks verwalten", ManageGuildExpressions: "Ausdrücke verwalten", ManageEmojisAndStickers: "Ausdrücke verwalten",
  UseApplicationCommands: "App-Befehle verwenden", RequestToSpeak: "Redeanfrage", ManageEvents: "Events verwalten", ManageThreads: "Threads verwalten",
  CreatePublicThreads: "Öffentliche Threads erstellen", CreatePrivateThreads: "Private Threads erstellen", UseExternalStickers: "Externe Sticker verwenden",
  SendMessagesInThreads: "Nachrichten in Threads senden", UseEmbeddedActivities: "Aktivitäten verwenden", ModerateMembers: "Mitglieder im Timeout",
  ViewCreatorMonetizationAnalytics: "Monetarisierungsanalysen ansehen", UseSoundboard: "Soundboard verwenden", CreateGuildExpressions: "Ausdrücke erstellen",
  CreateEvents: "Events erstellen", UseExternalSounds: "Externe Sounds verwenden", SendVoiceMessages: "Sprachnachrichten senden", SendPolls: "Umfragen erstellen",
  UseExternalApps: "Externe Apps verwenden", PinMessages: "Nachrichten anpinnen", BypassSlowmode: "Slowmode umgehen",
};
export const permissionNameDe = (p: string) => PERMISSION_NAMES_DE[p] ?? p;
