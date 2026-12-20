-- Standardfarbe für Einbettungen: QwickDesk-Logoblau #3f90ff statt neutralem Grau #e6e6e6.
-- Bestehende Werte werden nur ersetzt, wenn sie noch auf dem alten Standard stehen.
ALTER TABLE `DiscordSettings` ALTER COLUMN `panelColor` SET DEFAULT '#3f90ff';
ALTER TABLE `ReactionRolePanel` ALTER COLUMN `color` SET DEFAULT '#3f90ff';
ALTER TABLE `CustomCommand` ALTER COLUMN `color` SET DEFAULT '#3f90ff';

UPDATE `DiscordSettings` SET `panelColor` = '#3f90ff' WHERE LOWER(`panelColor`) = '#e6e6e6';
UPDATE `ReactionRolePanel` SET `color` = '#3f90ff' WHERE LOWER(`color`) = '#e6e6e6';
UPDATE `CustomCommand` SET `color` = '#3f90ff' WHERE LOWER(`color`) = '#e6e6e6';
UPDATE `BotModule` SET `config` = REPLACE(REPLACE(`config`, '"#e6e6e6"', '"#3f90ff"'), '"#E6E6E6"', '"#3f90ff"') WHERE `config` LIKE '%e6e6e6%';
