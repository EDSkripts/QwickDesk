-- Anhänge für Bewerbungen
ALTER TABLE `Attachment` ADD COLUMN `applicationId` VARCHAR(191) NULL;
CREATE INDEX `Attachment_applicationId_idx` ON `Attachment`(`applicationId`);
ALTER TABLE `Attachment` ADD CONSTRAINT `Attachment_applicationId_fkey` FOREIGN KEY (`applicationId`) REFERENCES `Application`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
