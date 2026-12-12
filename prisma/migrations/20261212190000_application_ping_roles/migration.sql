-- Rollen, die bei neuen Bewerbungen im Bewerbungskanal erwähnt werden
ALTER TABLE `DiscordSettings` ADD COLUMN `applicationPingRoleIds` JSON NOT NULL DEFAULT (JSON_ARRAY());
