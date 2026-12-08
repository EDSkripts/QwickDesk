# Deployment

## Docker Compose

`docker-compose.yml` startet fünf Dienste aus **einem** Image:

| Dienst | Befehl | Hinweis |
|---|---|---|
| `db` | postgres:17-alpine | Volume `pgdata`, Healthcheck `pg_isready` |
| `migrate` | `prisma migrate deploy && npm run db:seed` | einmalig, alle App-Dienste warten auf erfolgreichen Abschluss |
| `web` | `npm run start` | Port `${WEB_PORT:-3000}`, Healthcheck `/api/health` |
| `bot` | `npm run bot` | ohne Token beendet er sich mit klarer Meldung und wird neu gestartet |
| `worker` | `npm run worker` | Reports, Erinnerungen, Aufbewahrung |

Volumes: `pgdata` (Datenbank), `uploads` (Dateien), `backups` (Sicherungen).

### Update

```bash
git pull
docker compose up -d --build     # migrate läuft automatisch vor web/bot/worker
```

Nach Änderungen an Slash-Commands zusätzlich:

```bash
docker compose run --rm bot npm run bot:deploy-commands
```

## Reverse Proxy (HTTPS)

Die App muss hinter einem TLS-terminierenden Proxy laufen (Caddy, nginx, Traefik). Wichtig:

- `APP_URL` muss exakt der öffentlichen URL entsprechen (Schema + Host).
- Der Proxy muss `Host` bzw. `X-Forwarded-Host` und `X-Forwarded-Proto` weitergeben – Next.js prüft bei Server Actions Origin gegen Host (CSRF-Schutz). Stimmen sie nicht überein, schlagen alle Formulare fehl.
- Session-Cookies sind in Produktion `Secure` – ohne HTTPS ist kein Login möglich.

Beispiel Caddy:

```
team.example.com {
  reverse_proxy 127.0.0.1:3000
}
```

Beispiel nginx:

```nginx
location / {
  proxy_pass http://127.0.0.1:3000;
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-Host $host;
  proxy_set_header X-Forwarded-Proto $scheme;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  client_max_body_size 20m;
}
```

## Ohne Docker (systemd)

Je Prozess eine Unit, z. B. `/etc/systemd/system/nexora-web.service`:

```ini
[Unit]
Description=NEXORA Web
After=network.target postgresql.service

[Service]
WorkingDirectory=/opt/nexora
EnvironmentFile=/opt/nexora/.env
ExecStart=/usr/bin/npm run start
Restart=always
User=nexora

[Install]
WantedBy=multi-user.target
```

Analog `nexora-bot.service` (`npm run bot`) und `nexora-worker.service` (`npm run worker`). Vor jedem Neustart nach einem Update: `npm ci && npx prisma migrate deploy && npm run build`.

## Fortschritts-/Deployment-Reports

```bash
npm run report:progress -- --phase 8 --title "Deployment" --summary "Version x.y ausgerollt" --next "-"
```

Sendet über `DISCORD_WEBHOOK_URL`. Ist der Webhook nicht gesetzt, meldet das Skript dies ehrlich und sendet nichts.
