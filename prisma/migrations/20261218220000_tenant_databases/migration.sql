-- Eigene Datenbank pro Server: Status der Einrichtung
ALTER TABLE `Guild` ADD COLUMN `tenantRequestedAt` DATETIME(3) NULL,
    ADD COLUMN `tenantReadyAt` DATETIME(3) NULL,
    ADD COLUMN `tenantError` TEXT NULL;
