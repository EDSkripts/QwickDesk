-- Instagram/TikTok: Zugangsschlüssel und Kontoname je Feed
ALTER TABLE `SocialFeed`
    ADD COLUMN `accessTokenEnc` TEXT NULL,
    ADD COLUMN `refreshTokenEnc` TEXT NULL,
    ADD COLUMN `tokenExpiresAt` DATETIME(3) NULL,
    ADD COLUMN `accountName` TEXT NULL;
