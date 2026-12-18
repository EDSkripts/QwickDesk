-- maavim-Design: neue Standardfarbe Silberweiß statt Blau
ALTER TABLE `CustomCommand` MODIFY `color` TEXT NOT NULL DEFAULT '#e6e6e6';
ALTER TABLE `DiscordSettings` MODIFY `panelColor` TEXT NOT NULL DEFAULT '#e6e6e6';
ALTER TABLE `ReactionRolePanel` MODIFY `color` TEXT NOT NULL DEFAULT '#e6e6e6';
