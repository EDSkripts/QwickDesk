#!/usr/bin/env bash
# Holt neue Commits von GitHub (main) und baut/startet den Stack neu.
# Läuft per systemd-Timer alle 2 Minuten; "update.sh --force" baut immer neu.
# Der Rumpf steht in einer Funktion, damit bash das Skript komplett liest,
# bevor "git reset" die Datei selbst ersetzt.
set -euo pipefail

main() {
  cd /opt/nexora
  exec 9>/run/nexora-update.lock
  flock -n 9 || exit 0

  local compose=(docker compose -f docker-compose.yml -f deploy/vps/docker-compose.vps.yml)
  git fetch -q origin main
  local local_rev remote_rev
  local_rev=$(git rev-parse HEAD)
  remote_rev=$(git rev-parse origin/main)
  if [ "$local_rev" = "$remote_rev" ] && [ "${1:-}" != "--force" ]; then exit 0; fi

  echo "[update] $(date -Is) ${local_rev:0:7} -> ${remote_rev:0:7}"
  git reset -q --hard origin/main
  "${compose[@]}" build --pull
  "${compose[@]}" up -d --remove-orphans
  docker image prune -f >/dev/null
  echo "[update] fertig: $(git log -1 --format='%h %s')"
}

main "$@"
