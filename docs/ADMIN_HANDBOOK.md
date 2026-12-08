# Admin-Handbuch

## Erste Schritte nach der Installation

1. Als Owner anmelden, Passwort ändern, `SEED_OWNER_PASSWORD` aus `.env` entfernen.
2. **Einstellungen → Allgemein/Sicherheit/Datenschutz** prüfen.
3. **Team → Rollen:** Standardrollen (Owner, Administrator, Management, Teamleitung, Moderator, Supporter, Designer, Developer, Bewerber) an eure Struktur anpassen. Rechte werden pro Rolle vergeben; die Owner-Rolle hat immer alle Rechte; Systemrollen können nicht gelöscht werden.
4. **Team → Mitglieder:** Mitglieder anlegen. Mit aktiviertem Login und Startpasswort erhalten sie Zugang zum Dashboard; das Passwort teilt ihr ihnen über einen sicheren Kanal mit und sie ändern es unter *Profil*. Mitglieder ohne Login dienen nur der Teamübersicht.
5. Discord einrichten: [DISCORD_BOT_SETUP.md](DISCORD_BOT_SETUP.md).
6. **Bewerbungen → Formular:** Positionen und Fragen pflegen (gelten für Web und Discord).

## Rechte (Auszug)

| Bereich | Rechte |
|---|---|
| Team | `team.view`, `team.manage`, `team.internal`, `team.records`, `departments.manage`, `roles.manage`, `users.manage` |
| Abwesenheiten | `absences.request`, `absences.view`, `absences.manage` |
| Organisation | `calendar.*`, `tasks.*`, `announcements.*`, `documents.*` |
| Support | `tickets.view`, `tickets.reply`, `tickets.edit`, `tickets.close`, `tickets.delete` |
| Bewerbungen | `applications.view`, `applications.edit`, `applications.decide`, `applications.configure` |
| System | `analytics.view`, `discord.view`, `discord.manage`, `audit.view`, `settings.manage` |

Eine Rolle kann nur Rollen bearbeiten bzw. vergeben, die in der Hierarchie unter ihr stehen.

## Tägliche Arbeit

- **Tickets:** Ansichten *Offen, Meine, Nicht zugewiesen, Geschlossen, Archiv*. Antworten im Web erscheinen im Discord-Ticketkanal und umgekehrt. Interne Notizen bleiben im Web. Transcript per Button oder `/ticket-transcript`.
- **Bewerbungen:** Status ändern (eingegangen → in Prüfung → Gespräch → angenommen/abgelehnt), Notizen, Zuweisung, Gesprächstermin (legt einen Kalendereintrag an). Bewerber werden per Discord-DM über Statusänderungen informiert; bei Annahme wird die hinterlegte Discord-Rolle vergeben. Nach Ablauf der Aufbewahrungsfrist werden abgeschlossene Bewerbungen anonymisiert.
- **Kalender & Aufgaben:** Wiederkehrende Termine, Erinnerungen (Worker), Kanban per Drag & Drop.
- **Ankündigungen:** Optional in den Discord-Ankündigungskanal posten; Lesestatus pro Mitglied.

## Sicherheit

- **Profil → Sitzungen:** eigene Sessions einsehen und beenden. Wer Mitglieder verwalten darf, kann den Login eines Mitglieds deaktivieren oder es als ausgetreten markieren – alle seine Sessions werden dabei sofort beendet.
- Nach zu vielen Fehlversuchen wird ein Konto temporär gesperrt; Login-Versuche sind zusätzlich pro IP limitiert.
- **Audit-Log:** jede schreibende Aktion mit Akteur, Quelle (Web/Discord/System), altem und neuem Wert (sensible Felder entfernt).

## Reports & Störungen

- **Einstellungen → Reports:** Kategorien an/aus, Test-Report, fehlgeschlagene Reports und Discord-Aufträge erneut einreihen.
- **Discord:** Bot-Status (Heartbeat, Latenz), Logs der Bot-Aktionen.
- `GET /api/health` für externes Monitoring.

## Wartung

- Backups: [BACKUP.md](BACKUP.md)
- Updates: [DEPLOYMENT.md](DEPLOYMENT.md#update)
- Schlüsselrotation `APP_ENCRYPTION_KEY`: Schlüssel ändern, Bot neu starten, Bot-Token im Dashboard neu speichern.
