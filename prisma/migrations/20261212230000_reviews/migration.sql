-- CreateTable
CREATE TABLE `Review` (
    `id` VARCHAR(191) NOT NULL,
    `number` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` VARCHAR(191) NOT NULL,
    `userTag` TEXT NOT NULL,
    `avatarUrl` TEXT NULL,
    `rating` INTEGER NOT NULL,
    `comment` TEXT NOT NULL,
    `hidden` BOOLEAN NOT NULL DEFAULT false,
    `staffReply` TEXT NULL,
    `channelId` TEXT NULL,
    `messageId` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Review_number_key`(`number`),
    UNIQUE INDEX `Review_userId_key`(`userId`),
    INDEX `Review_hidden_rating_idx`(`hidden`, `rating`),
    INDEX `Review_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

