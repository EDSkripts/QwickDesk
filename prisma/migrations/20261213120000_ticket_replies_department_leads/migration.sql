-- Ticket-Antworten: Verweis auf die beantwortete Nachricht
ALTER TABLE `TicketMessage` ADD COLUMN `replyToId` VARCHAR(191) NULL;
CREATE INDEX `TicketMessage_replyToId_idx` ON `TicketMessage`(`replyToId`);
ALTER TABLE `TicketMessage` ADD CONSTRAINT `TicketMessage_replyToId_fkey` FOREIGN KEY (`replyToId`) REFERENCES `TicketMessage`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Abteilungen: mehrere Leitungen (n:m)
CREATE TABLE `_DepartmentLeads` (
    `A` VARCHAR(191) NOT NULL,
    `B` VARCHAR(191) NOT NULL,

    UNIQUE INDEX `_DepartmentLeads_AB_unique`(`A`, `B`),
    INDEX `_DepartmentLeads_B_index`(`B`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `_DepartmentLeads` ADD CONSTRAINT `_DepartmentLeads_A_fkey` FOREIGN KEY (`A`) REFERENCES `Department`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `_DepartmentLeads` ADD CONSTRAINT `_DepartmentLeads_B_fkey` FOREIGN KEY (`B`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Bestehende Einzel-Leitung übernehmen, dann alte Spalte entfernen
INSERT INTO `_DepartmentLeads` (`A`, `B`) SELECT `id`, `leadId` FROM `Department` WHERE `leadId` IS NOT NULL;

ALTER TABLE `Department` DROP FOREIGN KEY `Department_leadId_fkey`;
DROP INDEX `Department_leadId_fkey` ON `Department`;
ALTER TABLE `Department` DROP COLUMN `leadId`;
