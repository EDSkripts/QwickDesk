-- Kalender: Termin optional mit einem Support-Ticket verknüpfen
ALTER TABLE `CalendarEvent` ADD COLUMN `ticketId` VARCHAR(191) NULL;

CREATE INDEX `CalendarEvent_ticketId_idx` ON `CalendarEvent`(`ticketId`);

ALTER TABLE `CalendarEvent` ADD CONSTRAINT `CalendarEvent_ticketId_fkey` FOREIGN KEY (`ticketId`) REFERENCES `Ticket`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
