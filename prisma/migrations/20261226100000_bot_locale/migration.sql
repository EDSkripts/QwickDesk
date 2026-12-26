-- Sprache der Discord-Texte je Server (en | de). Neue Server starten auf Englisch,
-- bereits eingerichtete Server bleiben auf Deutsch, bis sie im Dashboard umgestellt werden.
ALTER TABLE `DiscordSettings` ADD COLUMN `botLocale` VARCHAR(5) NOT NULL DEFAULT 'en';
UPDATE `DiscordSettings` SET `botLocale` = 'de';
