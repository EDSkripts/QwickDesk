-- Eigenes Panel-Logo und Supportzeiten
ALTER TABLE `DiscordSettings`
  ADD COLUMN `panelLogoAssetId` TEXT NULL,
  ADD COLUMN `supportHoursEnabled` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `supportHours` JSON NULL,
  ADD COLUMN `supportOutsideMode` VARCHAR(16) NOT NULL DEFAULT 'info',
  ADD COLUMN `supportOutsideText` TEXT NOT NULL DEFAULT 'Wir sind gerade außerhalb unserer Supportzeiten. Dein Ticket wird bearbeitet, sobald das Team wieder da ist.';
