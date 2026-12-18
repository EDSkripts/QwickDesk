-- Ticket schließen/archivieren + Termin-Ping im Ticket
ALTER TABLE `DiscordSettings` ADD COLUMN `ticketCreatorCanClose` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `ticketAutoArchiveMinutes` INTEGER NOT NULL DEFAULT 1;
ALTER TABLE `CalendarEvent` ADD COLUMN `ticketPingFor` DATETIME(3) NULL;
-- Ticket-Termine sind immer geteilt
UPDATE `CalendarEvent` SET `visibility` = 'TEAM' WHERE `ticketId` IS NOT NULL;
