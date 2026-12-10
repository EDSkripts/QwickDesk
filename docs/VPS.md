# Betrieb auf dem VPS (maavim-vps)

Webseite, Datenbank, Discord-Bot und Worker laufen zusammen per Docker auf dem VPS
`maavim-vps` (ForgeHost, Ubuntu 24.04, 2 vCPU, 8 GB RAM).

| Teil | Wo |
|---|---|
| Projekt | `/opt/nexora` (Git-Klon von `main`) |
| Geheime Werte | `/opt/nexora/.env` (Rechte 600, nicht im Repository) |
| Container | `db` (MariaDB 10.11), `migrate`, `web`, `bot`, `worker`, `caddy` |
| HTTPS | Caddy holt das Let's-Encrypt-Zertifikat automatisch (`deploy/vps/Caddyfile`) |
| Daten | Docker-Volumes `dbdata`, `uploads`, `backups`, `caddy_data` |

## Automatische Updates

`nexora-update.timer` prüft alle 2 Minuten, ob es auf GitHub neue Commits auf `main` gibt.
Wenn ja, führt `deploy/vps/update.sh` aus:

1. `git reset --hard origin/main`
2. Image neu bauen
3. Stack neu starten (`migrate` wendet neue Migrationen an)

Den Code holt der Server über einen Deploy-Key, der nur lesen darf („maavim-vps (nur lesen)“ im GitHub-Repository).

```bash
journalctl -u nexora-update --since today      # Update-Protokoll
bash /opt/nexora/deploy/vps/update.sh --force  # sofort neu bauen
```

## Sicherung

Jeden Tag um 04:15 Uhr läuft `npm run backup` im `web`-Container. Das ist in `/etc/cron.d/nexora-backup` eingetragen.
Die Sicherungen liegen im Volume `backups`, es werden 14 aufbewahrt.

## Häufige Befehle

```bash
cd /opt/nexora
C="docker compose -f docker-compose.yml -f deploy/vps/docker-compose.vps.yml"
$C ps                     # Status
$C logs -f --tail 50 bot  # Bot-Protokoll
$C restart bot            # Bot neu starten (z. B. nach neuem Token)
```

## Absicherung

- Firewall (ufw): nur die Ports 22, 80 und 443 sind offen.
- SSH: Anmeldung nur mit Schlüssel, Passwort-Login ist abgeschaltet. Falls du dich ausgesperrt hast, nutze die noVNC-Konsole bei ForgeHost.
- fail2ban ist aktiv, Sicherheitsupdates werden automatisch installiert (unattended-upgrades).
