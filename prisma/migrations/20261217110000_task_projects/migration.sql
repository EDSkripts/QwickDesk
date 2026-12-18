-- Aufgaben-Projekte (eigene Reiter) mit Freigabe: Team / privat / bestimmte Personen
CREATE TABLE `TaskProject` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(60) NOT NULL,
    `color` VARCHAR(7) NOT NULL DEFAULT '#ffffff',
    `visibility` ENUM('TEAM', 'PRIVATE', 'SHARED') NOT NULL DEFAULT 'TEAM',
    `ownerId` VARCHAR(191) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `TaskProject_ownerId_idx`(`ownerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `TaskProjectMember` (
    `projectId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `TaskProjectMember_userId_idx`(`userId`),
    PRIMARY KEY (`projectId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `Task` ADD COLUMN `projectId` VARCHAR(191) NULL;
CREATE INDEX `Task_projectId_idx` ON `Task`(`projectId`);

ALTER TABLE `Task` ADD CONSTRAINT `Task_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `TaskProject`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `TaskProject` ADD CONSTRAINT `TaskProject_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `TaskProjectMember` ADD CONSTRAINT `TaskProjectMember_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `TaskProject`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `TaskProjectMember` ADD CONSTRAINT `TaskProjectMember_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
