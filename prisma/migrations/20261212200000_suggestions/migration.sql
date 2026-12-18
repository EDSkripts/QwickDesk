-- CreateTable
CREATE TABLE `Suggestion` (
    `id` VARCHAR(191) NOT NULL,
    `number` INTEGER NOT NULL AUTO_INCREMENT,
    `title` TEXT NOT NULL,
    `content` TEXT NOT NULL,
    `authorId` VARCHAR(191) NOT NULL,
    `authorTag` TEXT NOT NULL,
    `status` ENUM('OPEN', 'REVIEW', 'PLANNED', 'ACCEPTED', 'REJECTED', 'DONE') NOT NULL DEFAULT 'OPEN',
    `staffNote` TEXT NULL,
    `decidedByTag` TEXT NULL,
    `decidedAt` DATETIME(3) NULL,
    `channelId` TEXT NULL,
    `messageId` TEXT NULL,
    `threadId` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Suggestion_number_key`(`number`),
    INDEX `Suggestion_status_idx`(`status`),
    INDEX `Suggestion_authorId_idx`(`authorId`),
    INDEX `Suggestion_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SuggestionVote` (
    `id` VARCHAR(191) NOT NULL,
    `suggestionId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `value` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `SuggestionVote_suggestionId_idx`(`suggestionId`),
    UNIQUE INDEX `SuggestionVote_suggestionId_userId_key`(`suggestionId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `SuggestionVote` ADD CONSTRAINT `SuggestionVote_suggestionId_fkey` FOREIGN KEY (`suggestionId`) REFERENCES `Suggestion`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

