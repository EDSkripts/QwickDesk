-- Tickets: Eskalation (Stufe + zusätzliche Rollen); Einstellungen: Eskalationsstufen
ALTER TABLE `Ticket` ADD COLUMN `extraRoleIds` JSON NULL, ADD COLUMN `escalationLevel` INTEGER NOT NULL DEFAULT 0;
UPDATE `Ticket` SET `extraRoleIds` = JSON_ARRAY() WHERE `extraRoleIds` IS NULL;
ALTER TABLE `Ticket` MODIFY `extraRoleIds` JSON NOT NULL;
ALTER TABLE `DiscordSettings` ADD COLUMN `ticketEscalation` JSON NULL;
UPDATE `DiscordSettings` SET `ticketEscalation` = JSON_ARRAY() WHERE `ticketEscalation` IS NULL;
ALTER TABLE `DiscordSettings` MODIFY `ticketEscalation` JSON NOT NULL;

-- Aufgaben: frei benennbare Spalten je Reiter
CREATE TABLE `TaskColumn` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NULL,
    `title` VARCHAR(40) NOT NULL,
    `status` ENUM('OPEN', 'IN_PROGRESS', 'WAITING', 'DONE', 'CANCELLED') NOT NULL DEFAULT 'OPEN',
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `TaskColumn_projectId_sortOrder_idx`(`projectId`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `TaskColumn` ADD CONSTRAINT `TaskColumn_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `TaskProject`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `Task` ADD COLUMN `columnId` VARCHAR(191) NULL;
CREATE INDEX `Task_columnId_idx` ON `Task`(`columnId`);
ALTER TABLE `Task` ADD CONSTRAINT `Task_columnId_fkey` FOREIGN KEY (`columnId`) REFERENCES `TaskColumn`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
