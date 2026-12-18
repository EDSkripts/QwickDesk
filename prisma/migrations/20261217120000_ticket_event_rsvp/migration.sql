-- Terminanfrage im Ticket (Annehmen / Ablehnen / Vielleicht)
ALTER TABLE `CalendarEvent` ADD COLUMN `ticketRsvp` VARCHAR(16) NULL,
    ADD COLUMN `ticketRsvpAt` DATETIME(3) NULL,
    ADD COLUMN `ticketRsvpMessageId` VARCHAR(32) NULL;
