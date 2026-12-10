# Betrieb auf Plesk (Webhosting mit Node.js)

Gilt für das Webhosting-Paket von **Maavim-Modding-Team.de** (Plesk Obsidian, Node.js 24, MariaDB 10.11, kein SSH).

## Ablauf

```
git push (main) ──► GitHub Actions: lint, Tests, Build ──► Branch `deploy` (fertiges Paket)
                                                              │ Webhook
                                                              ▼
                                   Plesk Git: holt `deploy` nach /httpdocs ──► Passenger startet start.cjs neu
                                                                                 ├─ ../nexora.env laden
                                                                                 ├─ Datenbank-Migrationen
                                                                                 ├─ Ersteinrichtung (nur leere DB)
                                                                                 └─ Next.js-Server
```

Auf dem Server wird nichts gebaut und kein `npm install` ausgeführt: Der Branch `deploy` enthält bereits alles (`node_modules` für Linux x64).

## Einmalige Einrichtung

1. **Datenbank** – *Datenbanken → Datenbank hinzufügen*: Name z. B. `nexora`, Server `localhost:3306` (MariaDB), Datenbankbenutzer anlegen.
2. **Node.js** – *Websites & Domains → Node.js*:
   - Node.js-Version **24**, Anwendungsmodus `production`
   - Stammverzeichnis der Anwendung **`/httpdocs`**, Startdatei **`start.cjs`**
   - Dokumentenstamm **`/httpdocs/public`** (wichtig: sonst wären Programmdateien direkt abrufbar)
3. **Git** – *Websites & Domains → Git → Repository hinzufügen*:
   - Remote-Repository `git@github.com:EDSkripts/Maavim-Modding-Team.git`, Branch **`deploy`**
   - Bereitstellungsmodus **automatisch**, Bereitstellungspfad **`/httpdocs`**
   - Den von Plesk angezeigten **SSH-Schlüssel** auf GitHub unter *Settings → Deploy keys* eintragen (nur Lesezugriff).
   - Die von Plesk angezeigte **Webhook-URL** auf GitHub unter *Settings → Webhooks* eintragen (Content type `application/json`, Ereignis *push*).
4. **Konfiguration** – Datei **`nexora.env`** im Hauptverzeichnis des Webspace (eine Ebene **über** `httpdocs`, per *Dateien*-Manager) anlegen. Vorlage: Abschnitt unten. Diese Datei ist nicht öffentlich erreichbar und liegt nicht im Repository.
5. **Node.js aktivieren** bzw. *App neu starten*. Beim ersten Start legt die App alle Tabellen an und erstellt das Owner-Konto aus `SEED_OWNER_*`.
6. **Dauerbetrieb** – *Geplante Aufgaben → Aufgabe hinzufügen → URL abrufen*: `https://maavim-modding-team.de/api/health`, alle 5 Minuten. Passenger legt Apps ohne Anfragen sonst schlafen.

## Vorlage `nexora.env`

```ini
APP_URL=https://maavim-modding-team.de
DATABASE_URL=mysql://<DB-Benutzer>:<DB-Passwort>@localhost:3306/<Datenbankname>
# 32 Byte Base64 – einmalig erzeugen und NIE wieder ändern (sonst sind gespeicherte Secrets unlesbar)
APP_ENCRYPTION_KEY=
DISCORD_WEBHOOK_URL=
SEED_OWNER_EMAIL=
SEED_OWNER_USERNAME=owner
SEED_OWNER_PASSWORD=
# Uploads außerhalb von httpdocs, damit sie Deployments überleben
UPLOAD_DIR=../nexora-data/uploads
DB_POOL_SIZE=5
```

Sonderzeichen im DB-Passwort (`@ : / ? # %`) in der `DATABASE_URL` URL-kodieren (z. B. `@` → `%40`).

## Discord-Bot und Worker

Passenger betreibt nur den Webserver. Bot (`npm run bot`) und Worker (`npm run worker`) müssen dauerhaft laufen und brauchen dafür einen Rechner mit Node.js, der die Datenbank erreicht (Standard bei Plesk: nur `localhost`). Bis dahin laufen Dashboard, Tickets im Web, Bewerbungen usw. normal; Discord-Aufträge warten in der Outbox.

## Fehlersuche

| Symptom | Prüfen |
|---|---|
| Seite zeigt Passenger-Fehler | *Node.js → Protokolle* bzw. *Protokolle* der Domain: Zeilen mit `[start]` |
| `DATABASE_URL fehlt` | `nexora.env` liegt nicht eine Ebene über `httpdocs` |
| `Access denied for user` | Benutzer/Passwort/Datenbankname in `DATABASE_URL` |
| Änderungen kommen nicht an | GitHub → *Actions* (Build grün?) und Plesk → *Git* (letzter Abruf) |
