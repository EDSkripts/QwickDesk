-- Bewerbungskriterien je Position (eine Zeile = ein Kriterium)
ALTER TABLE `ApplicationPosition` ADD COLUMN `requirements` TEXT NULL;

-- Vorschläge für die Standard-Positionen – im Dashboard unter Bewerbungen → Formular anpassbar
UPDATE `ApplicationPosition` SET `requirements` = 'Mitglied auf unserem Discord-Server\nMindestens 16 Jahre alt\nGute Deutschkenntnisse in Wort und Schrift\nFreundlicher, geduldiger Umgang mit der Community\nRegelmäßig aktiv (mehrere Stunden pro Woche)' WHERE `key` = 'supporter' AND `requirements` IS NULL;
UPDATE `ApplicationPosition` SET `requirements` = 'Mitglied auf unserem Discord-Server\nMindestens 16 Jahre alt\nKenntnis unserer Server-Regeln\nRuhiges, faires Auftreten auch in Konflikten\nRegelmäßig aktiv (mehrere Stunden pro Woche)' WHERE `key` = 'moderator' AND `requirements` IS NULL;
UPDATE `ApplicationPosition` SET `requirements` = 'Mitglied auf unserem Discord-Server\nMindestens 16 Jahre alt\nErfahrung mit Lua oder JavaScript/TypeScript\nUmgang mit Git bzw. GitHub\nArbeitsproben oder Projekte, die du zeigen kannst' WHERE `key` = 'developer' AND `requirements` IS NULL;
UPDATE `ApplicationPosition` SET `requirements` = 'Mitglied auf unserem Discord-Server\nMindestens 16 Jahre alt\nSicherer Umgang mit einem Grafik- oder Videoprogramm\nPortfolio oder Arbeitsproben\nGefühl für einen einheitlichen Stil' WHERE `key` = 'designer' AND `requirements` IS NULL;
UPDATE `ApplicationPosition` SET `requirements` = 'Mitglied auf unserem Discord-Server\nMindestens 18 Jahre alt\nErfahrung in einem Team (z. B. als Supporter oder Moderator)\nOrganisationstalent und Verlässlichkeit\nRegelmäßig aktiv und gut erreichbar' WHERE `key` = 'management' AND `requirements` IS NULL;
UPDATE `ApplicationPosition` SET `requirements` = 'Mitglied auf unserem Discord-Server\nMindestens 16 Jahre alt\nBeschreibe, was du einbringen möchtest' WHERE `key` = 'other' AND `requirements` IS NULL;
