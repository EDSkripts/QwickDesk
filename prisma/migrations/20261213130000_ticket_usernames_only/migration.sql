-- Datenschutz: In Tickets werden Teammitglieder nur noch mit Benutzernamen gezeigt.
-- Bestehende Klarnamen in Ticketdaten durch den Benutzernamen ersetzen.

-- Team-Nachrichten (Web und verknüpfte Discord-Konten)
UPDATE `TicketMessage` m JOIN `User` u ON u.`id` = m.`authorUserId`
SET m.`authorName` = u.`username`
WHERE m.`isStaff` = true;

-- Im Dashboard erstellte Tickets (Ersteller ist ein Teammitglied)
UPDATE `Ticket` t JOIN `User` u ON u.`id` = t.`creatorUserId`
SET t.`creatorName` = u.`username`
WHERE t.`source` = 'WEB';

-- Systemzeilen („Max Mustermann hat das Ticket übernommen“ …)
UPDATE `TicketMessage` m JOIN `User` u
  ON CHAR_LENGTH(TRIM(CONCAT_WS(' ', NULLIF(u.`firstName`, ''), NULLIF(u.`lastName`, '')))) >= 3
 AND TRIM(CONCAT_WS(' ', NULLIF(u.`firstName`, ''), NULLIF(u.`lastName`, ''))) <> u.`username`
 AND m.`content` LIKE CONCAT('%', TRIM(CONCAT_WS(' ', NULLIF(u.`firstName`, ''), NULLIF(u.`lastName`, ''))), '%')
SET m.`content` = REPLACE(m.`content`, TRIM(CONCAT_WS(' ', NULLIF(u.`firstName`, ''), NULLIF(u.`lastName`, ''))), u.`username`)
WHERE m.`source` = 'SYSTEM';
