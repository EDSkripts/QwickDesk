-- Mehr-Server-Betrieb: Server-Liste, Server-Zugriff pro Nutzer, eigener Bot pro Server
CREATE TABLE `Guild` (
    `id` VARCHAR(20) NOT NULL,
    `name` TEXT NOT NULL,
    `iconHash` VARCHAR(64) NULL,
    `ownerId` VARCHAR(20) NULL,
    `memberCount` INTEGER NOT NULL DEFAULT 0,
    `joinedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `leftAt` DATETIME(3) NULL,
    `updatedAt` DATETIME(3) NOT NULL,
    INDEX `Guild_leftAt_idx`(`leftAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `UserGuild` (
    `userId` VARCHAR(191) NOT NULL,
    `guildId` VARCHAR(20) NOT NULL,
    `name` TEXT NOT NULL,
    `iconHash` VARCHAR(64) NULL,
    `isOwner` BOOLEAN NOT NULL DEFAULT false,
    `canManage` BOOLEAN NOT NULL DEFAULT false,
    `updatedAt` DATETIME(3) NOT NULL,
    INDEX `UserGuild_guildId_idx`(`guildId`),
    PRIMARY KEY (`userId`, `guildId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `CustomBot` (
    `guildId` VARCHAR(20) NOT NULL,
    `applicationId` VARCHAR(20) NOT NULL,
    `botUserId` VARCHAR(20) NOT NULL,
    `name` TEXT NOT NULL,
    `avatarHash` VARCHAR(64) NULL,
    `tokenEnc` TEXT NOT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `status` VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    `lastError` TEXT NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    PRIMARY KEY (`guildId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `UserGuild` ADD CONSTRAINT `UserGuild_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
