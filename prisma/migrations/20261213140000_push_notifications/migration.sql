-- Push-Benachrichtigungen (Web-Push + Android/FCM)
ALTER TABLE `Notification` ADD COLUMN `pushedAt` DATETIME(3) NULL;
-- Bestehende Benachrichtigungen gelten als versendet (kein nachträglicher Push alter Einträge)
UPDATE `Notification` SET `pushedAt` = `createdAt`;
CREATE INDEX `Notification_pushedAt_createdAt_idx` ON `Notification`(`pushedAt`, `createdAt`);

CREATE TABLE `PushSubscription` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `kind` ENUM('WEB', 'FCM') NOT NULL,
    `endpoint` VARCHAR(768) NOT NULL,
    `p256dh` TEXT NULL,
    `auth` TEXT NULL,
    `userAgent` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastUsedAt` DATETIME(3) NULL,
    `failures` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `PushSubscription_endpoint_key`(`endpoint`),
    INDEX `PushSubscription_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `PushSubscription` ADD CONSTRAINT `PushSubscription_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
