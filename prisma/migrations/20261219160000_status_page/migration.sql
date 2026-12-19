-- Statusseite: Tagesmessungen je Dienst, Störungen und deren Updates
CREATE TABLE `StatusDaily` (
    `service` VARCHAR(32) NOT NULL,
    `day` VARCHAR(10) NOT NULL,
    `okCount` INTEGER NOT NULL DEFAULT 0,
    `degradedCount` INTEGER NOT NULL DEFAULT 0,
    `downCount` INTEGER NOT NULL DEFAULT 0,
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `StatusDaily_day_idx`(`day`),
    PRIMARY KEY (`service`, `day`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `StatusIncident` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(160) NOT NULL,
    `impact` ENUM('MINOR', 'MAJOR', 'CRITICAL', 'MAINTENANCE') NOT NULL DEFAULT 'MINOR',
    `phase` ENUM('INVESTIGATING', 'IDENTIFIED', 'MONITORING', 'RESOLVED') NOT NULL DEFAULT 'INVESTIGATING',
    `services` JSON NOT NULL,
    `auto` BOOLEAN NOT NULL DEFAULT false,
    `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `resolvedAt` DATETIME(3) NULL,
    `createdById` TEXT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `StatusIncident_resolvedAt_idx`(`resolvedAt`),
    INDEX `StatusIncident_startedAt_idx`(`startedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `StatusIncidentUpdate` (
    `id` VARCHAR(191) NOT NULL,
    `incidentId` VARCHAR(191) NOT NULL,
    `phase` ENUM('INVESTIGATING', 'IDENTIFIED', 'MONITORING', 'RESOLVED') NOT NULL,
    `message` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `StatusIncidentUpdate_incidentId_createdAt_idx`(`incidentId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `StatusIncidentUpdate` ADD CONSTRAINT `StatusIncidentUpdate_incidentId_fkey` FOREIGN KEY (`incidentId`) REFERENCES `StatusIncident`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
