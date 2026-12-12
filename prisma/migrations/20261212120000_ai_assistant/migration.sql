-- KI-Assistent: Wissensbasis und Frageverlauf
CREATE TABLE `AiKnowledge` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `content` MEDIUMTEXT NOT NULL,
    `sourceUrl` TEXT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `lastFetchedAt` DATETIME(3) NULL,
    `createdById` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `AiChatLog` (
    `id` VARCHAR(191) NOT NULL,
    `discordUserId` VARCHAR(32) NOT NULL,
    `discordUserTag` TEXT NOT NULL,
    `channelId` TEXT NOT NULL,
    `question` TEXT NOT NULL,
    `answer` TEXT NULL,
    `model` TEXT NOT NULL,
    `inputTokens` INTEGER NOT NULL DEFAULT 0,
    `outputTokens` INTEGER NOT NULL DEFAULT 0,
    `cacheReadTokens` INTEGER NOT NULL DEFAULT 0,
    `cacheWriteTokens` INTEGER NOT NULL DEFAULT 0,
    `webSearches` INTEGER NOT NULL DEFAULT 0,
    `error` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AiChatLog_discordUserId_createdAt_idx`(`discordUserId`, `createdAt`),
    INDEX `AiChatLog_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
