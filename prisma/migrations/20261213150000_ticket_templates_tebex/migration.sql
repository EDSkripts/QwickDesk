-- AlterTable

-- CreateTable
CREATE TABLE `TicketTemplate` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `content` TEXT NOT NULL,
    `categoryId` VARCHAR(191) NULL,
    `position` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `TicketTemplate_categoryId_idx`(`categoryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TicketCustomer` (
    `discordId` VARCHAR(20) NOT NULL,
    `tebexId` VARCHAR(100) NULL,
    `updatedById` VARCHAR(191) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `TicketCustomer_tebexId_idx`(`tebexId`),
    PRIMARY KEY (`discordId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `TicketTemplate` ADD CONSTRAINT `TicketTemplate_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `TicketCategory`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;


-- Startvorlagen (im Dashboard änderbar)
INSERT INTO `TicketTemplate` (`id`, `name`, `content`, `position`, `updatedAt`) VALUES
('tpl-begruessung', 'Begrüßung', 'Hallo {user},\n\nvielen Dank für dein Ticket {ticket}! Ich bin {bearbeiter} und kümmere mich jetzt um dein Anliegen. Einen Moment bitte.', 0, CURRENT_TIMESTAMP(3)),
('tpl-mehr-infos', 'Mehr Infos benötigt', 'Hallo {user},\n\ndamit wir dir helfen können, brauchen wir noch ein paar Infos:\n- Welches Script bzw. welche Resource betrifft es?\n- Welches Framework nutzt du (ESX, QBCore, Qbox)?\n- Die genaue Fehlermeldung aus der F8- bzw. Serverkonsole (gerne als Screenshot)', 1, CURRENT_TIMESTAMP(3)),
('tpl-tebex', 'Tebex-ID anfragen', 'Hallo {user},\n\nbitte schick uns deine Tebex-Transaktions-ID (beginnt mit „tbx-“). Du findest sie in der Kaufbestätigung per E-Mail.', 2, CURRENT_TIMESTAMP(3)),
('tpl-erledigt', 'Erledigt – Ticket schließen', 'Hallo {user},\n\nschön, dass wir helfen konnten! Falls noch etwas ist, schreib einfach hier. Ansonsten schließen wir das Ticket in Kürze.\n\nViele Grüße\n{bearbeiter}', 3, CURRENT_TIMESTAMP(3));
