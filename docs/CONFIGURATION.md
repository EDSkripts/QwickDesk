# Konfiguration

Alle Werte stehen in `.env` (Vorlage: `.env.example`). `.env` wird nie committet.

## Umgebungsvariablen

| Variable | Pflicht | Beschreibung |
|---|---|---|
| `APP_URL` | ja | Öffentliche Basis-URL ohne `/`. Wird für Links, CSRF-Origin-Prüfung und OAuth-Redirect genutzt. |
| `DATABASE_URL` | ja | MariaDB-/MySQL-Verbindung `mysql://…` (in Docker automatisch gesetzt). |
| `APP_ENCRYPTION_KEY` | ja | 32 Byte Base64. Verschlüsselt im Dashboard gespeicherte Secrets (Bot-Token). **Nicht ändern**, sonst sind gespeicherte Secrets unlesbar (dann neu eintragen). |
| `DISCORD_WEBHOOK_URL` | für Reports | Webhook für automatische System-Reports. Ohne Wert werden Reports als „übersprungen“ protokolliert. |
| `DISCORD_BOT_TOKEN` | für Bot | Alternativ verschlüsselt im Dashboard (Discord → Einstellungen); der Dashboard-Wert hat Vorrang. |
| `DISCORD_CLIENT_ID` | für Bot/OAuth | Application ID aus dem Developer Portal. |
| `DISCORD_GUILD_ID` | für Bot | Server-ID, auf dem der Bot arbeitet. |
| `DISCORD_CLIENT_SECRET` | optional | Für „Mit Discord anmelden“ und Konto-Verknüpfung. |
| `DISCORD_OAUTH_ENABLED` | optional | `true` schaltet Discord-Login frei. |
| `SMTP_*` | optional | E-Mail-Versand für Passwort-Reset. Ohne SMTP landet der Reset-Link im Server-Log. |
| `SEED_OWNER_*` | einmalig | Erster Owner-Account für `npm run db:seed`. |
| `UPLOAD_DIR`, `MAX_UPLOAD_MB` | optional | Ablage und Größenlimit für Uploads (nicht öffentlich ausgeliefert). |
| `POSTGRES_PASSWORD` | Docker | Passwort des DB-Containers. |
| `WEB_PORT` | optional | Host-Port des Web-Containers (Standard 3000). |
| `DB_POOL_SIZE` | optional | Verbindungen pro Prozess (Standard 10). |
| `BACKUP_DIR`, `BACKUP_KEEP`, `PG_DUMP_PATH` | optional | Siehe [BACKUP.md](BACKUP.md). |
| `SCREENSHOT_*` | optional | Browserpfad, App-URL und Login für Report-Screenshots, siehe [DEPLOYMENT.md](DEPLOYMENT.md). |

## Einstellungen im Dashboard

Unter **Einstellungen** (Recht `settings.manage`):

- **Allgemein:** Anzeigename, Organisation, Zeitzone, Akzentfarbe.
- **Sicherheit:** Session-Dauer (Stunden), „Angemeldet bleiben“-Dauer (Tage), Fehlversuche bis zur Kontosperre, Sperrdauer.
- **Datenschutz:** Aufbewahrungsfristen für abgeschlossene Bewerbungen (danach Anonymisierung), archivierte Tickets, Audit-Logs und versendete Reports – der Worker setzt sie automatisch durch.
- **Reports:** Kategorien einzeln aktivierbar (Team, Rollen, Tickets, Bewerbungen, Termine, Aufgaben, Abwesenheiten, Kommunikation, Einstellungen, Bot, Fehler, Sicherheit, System). Test-Report senden, fehlgeschlagene Reports erneut einreihen.

Unter **Discord** (Recht `discord.manage`): Bot-Token (verschlüsselt, maskiert angezeigt), Server-ID, Kanäle (Ticket-Log, Transcripts, Bewerbungen, Termine, Ankündigungen, Team-Benachrichtigungen, Bot-Log), Ticket-Kategorie, Support-Rollen, Rollen-Mapping Web ↔ Discord, Ticketpanel.

## Reports – was niemals gesendet wird

Report-Payloads werden vor dem Einreihen bereinigt: Felder wie Passwort, Token, Secret, Webhook-URL, Cookies, Session-IDs und Bewerbungsantworten werden entfernt bzw. als `[entfernt]` ersetzt. Doppelte Ereignisse werden über einen Deduplizierungsschlüssel verworfen; fehlgeschlagene Zustellungen werden mit Backoff wiederholt und nach der Höchstzahl an Versuchen als `DEAD` markiert.
