-- Neutrale Signatur im Ticket-Panel statt des alten Markennamens
ALTER TABLE `DiscordSettings` ALTER COLUMN `panelSignature` SET DEFAULT '— Dein Support-Team 🚀';
UPDATE `DiscordSettings` SET `panelSignature` = '— Dein Support-Team 🚀' WHERE `panelSignature` = '— Das **Maavim Modding Team** 🚀';
UPDATE `TicketCategory` SET `panelText` = REPLACE(`panelText`, 'Partnerschaft mit Maavim Modding eingehen?', 'Partnerschaft mit uns eingehen?') WHERE `panelText` LIKE '%Partnerschaft mit Maavim Modding eingehen?%';
