# Installation

## Voraussetzungen

- **Docker-Variante:** Docker Engine ≥ 24 mit Compose v2.
- **Manuell:** Node.js 22/24, MariaDB 10.11 (oder MySQL 8), für Backups `mariadb-dump`.
- **Plesk (Webhosting):** siehe [PLESK.md](PLESK.md).
- **Lokale Datenbank ohne Installation:** offizielles MariaDB-ZIP (Windows, 10.11) von archive.mariadb.org nach `.data/mariadb-bin` entpacken, dann `npm run db:local`.

## A) Docker (empfohlen)

1. Repository klonen und `.env` anlegen:
   ```bash
   cp .env.example .env
   ```
2. Pflichtwerte setzen:
   - `APP_URL` – öffentliche URL, z. B. `https://team.example.com`
   - `APP_ENCRYPTION_KEY` – `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`
   - `POSTGRES_PASSWORD` – starkes Passwort
   - `SEED_OWNER_EMAIL`, `SEED_OWNER_USERNAME`, `SEED_OWNER_PASSWORD` – erster Owner-Account (min. 10 Zeichen, Groß/Klein/Zahl)
   - `DATABASE_URL` muss nicht angepasst werden – Compose setzt sie für alle Container auf `db:3306`.
3. Starten:
   ```bash
   docker compose up -d --build
   docker compose logs -f migrate   # Migrationen + Seed, beendet sich danach
   ```
4. `APP_URL/login` öffnen, als Owner anmelden, **Passwort im Profil ändern** und `SEED_OWNER_PASSWORD` aus der `.env` entfernen.

Der Seed ist idempotent: Er legt Rechte, Standardrollen, Ticket-Kategorien, Bewerbungspositionen und -fragen an und erstellt den Owner nur, wenn er noch nicht existiert. Es werden keine Beispieldaten erzeugt.

## B) Manuell

```bash
npm ci
cp .env.example .env                    # DATABASE_URL auf eigene Datenbank setzen
npx prisma migrate deploy
npm run db:seed
npm run build
npm run start                           # Web auf Port 3000
npm run bot                             # eigener Prozess
npm run worker                          # eigener Prozess
```

Für Dauerbetrieb jeden Prozess über einen Supervisor (systemd, pm2) starten – siehe [DEPLOYMENT.md](DEPLOYMENT.md).

## Prüfung

- `GET /api/health` liefert `{"status":"ok"}` (HTTP 200), wenn die Datenbank erreichbar ist, sonst HTTP 503. Interne Details werden bewusst nicht ausgegeben.
- Im Dashboard unter **Discord** wird der Bot-Heartbeat angezeigt, unter **Einstellungen → Reports** ob der Webhook konfiguriert ist.
