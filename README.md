# Master Bot (Arbeitsname)

> Team-Dashboard + Discord-Bot. Ursprünglich entwickelt als **NEXORA** für das Maavim Modding Team. **Gesamtes Projektwissen: [docs/WISSEN.md](docs/WISSEN.md).**


Team-Management-Plattform mit Web-Dashboard und Discord-Bot: Team, Rollen & Rechte, Kalender, Kanban-Aufgaben, Tickets (bidirektional mit Discord synchronisiert), Bewerbungen, Ankündigungen, interne Nachrichten, Dokumente, Analytics, Audit-Log und automatische Discord-Reports.

## Komponenten

| Prozess | Start | Aufgabe |
|---|---|---|
| **web** | `npm run start` | Next.js-Dashboard + öffentliche Landingpage, Auth, API |
| **bot** | `npm run bot` | discord.js-Bot: Slash-Commands, Ticket-/Bewerbungs-Sync, Outbox-Verarbeitung |
| **worker** | `npm run worker` | Webhook-Report-Queue, Erinnerungen, Aufbewahrungsfristen |
| **db** | MariaDB 10.11 | einzige Quelle der Wahrheit |

## Schnellstart (Docker)

```bash
cp .env.example .env        # APP_URL, APP_ENCRYPTION_KEY, POSTGRES_PASSWORD, SEED_OWNER_* ausfüllen
docker compose up -d --build
```

Danach `http://<host>:3000/login` öffnen und mit dem Owner-Account anmelden. Details: [docs/INSTALLATION.md](docs/INSTALLATION.md).

## Lokale Entwicklung

```bash
npm install
cp .env.example .env
npm run db:local            # lokales MariaDB auf Port 33069 (separates Terminal, siehe docs/INSTALLATION.md)
npx prisma migrate deploy && npm run db:seed
npm run dev                 # http://localhost:3000
npm run bot                 # optional, benötigt Discord-Token
npm run worker              # optional
```

## Qualitätssicherung

```bash
npm run typecheck && npm run lint && npm test && npm run build
```

## Dokumentation

- [Gesamtwissen / Projektgedächtnis](docs/WISSEN.md)
- [Installation](docs/INSTALLATION.md)
- [Konfiguration](docs/CONFIGURATION.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Backup & Wiederherstellung](docs/BACKUP.md)
- [Discord-Bot einrichten](docs/DISCORD_BOT_SETUP.md)
- [Admin-Handbuch](docs/ADMIN_HANDBOOK.md)
- [Architektur & Entscheidungen](docs/ARCHITECTURE.md)
- [Apps: Android, iPhone, Windows, macOS](docs/APPS.md)

## Sicherheit

argon2id-Passwort-Hashing, serverseitige Sessions (nur Hash in der DB), CSRF-Schutz über Origin-Prüfung, Rate-Limiting und Brute-Force-Sperre, RBAC auf jeder Server-Action, verschlüsselt gespeicherte Secrets (AES-256-GCM), Secrets werden im Frontend nie vollständig angezeigt. Der Report-Webhook existiert ausschließlich als Umgebungsvariable `DISCORD_WEBHOOK_URL`.
