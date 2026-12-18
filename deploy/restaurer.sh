#!/bin/sh
# Remet une sauvegarde en place (base PostgreSQL + photos et documents).
#   ./deploy/restaurer.sh backups/archfield-2026-12-17.tar.gz
# ATTENTION : remplace les données actuelles par celles de la sauvegarde. Une sauvegarde du moment est faite avant.
set -e
cd "$(dirname "$0")/.."
ARCHIVE="$1"
[ -f "$ARCHIVE" ] || { echo "Indiquez l'archive : ./deploy/restaurer.sh backups/archfield-AAAA-MM-JJ.tar.gz"; exit 1; }
printf "Remplacer les données actuelles par %s ? Tapez OUI : " "$ARCHIVE"; read -r ok
[ "$ok" = "OUI" ] || { echo "Annulé."; exit 1; }
./deploy/sauvegarde.sh
TMP=$(mktemp -d)
tar -xzf "$ARCHIVE" -C "$TMP"
docker compose stop app
if [ -f "$TMP/base.pgdump" ]; then
  docker compose exec -T db pg_restore -U archfield -d archfield --clean --if-exists --no-owner < "$TMP/base.pgdump"
fi
for d in core-files uploads; do
  if [ -d "$TMP/$d" ]; then rm -rf "data/$d"; mv "$TMP/$d" "data/$d"; fi
done
[ -f "$TMP/backup.db" ] && mv "$TMP/backup.db" data/archfield.db
[ -f "$TMP/web-push.json" ] && mv "$TMP/web-push.json" data/web-push.json
rm -rf "$TMP"
docker compose start app
echo "Sauvegarde remise en place : $ARCHIVE"
