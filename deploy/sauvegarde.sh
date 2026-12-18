#!/bin/sh
# Sauvegarde de la base PostgreSQL, des photos et des documents dans backups/, une archive par jour, 14 jours gardés.
# Lancée chaque nuit à 3 h 30 (installée par deploy/installer.sh). Copie hors du serveur : voir deploy/HEBERGEMENT.md.
# Restaurer : voir « Restaurer une sauvegarde » dans deploy/HEBERGEMENT.md.
set -e
cd "$(dirname "$0")/.."
DAY=$(date +%Y-%m-%d)
mkdir -p backups data
rm -f data/backup.db data/base.pgdump

# 1. Base V1 (PostgreSQL) : copie cohérente même pendant que l'application tourne.
if grep -q "^DATABASE_URL=" .env 2>/dev/null; then
  # Base gérée chez l'hébergeur : elle a ses propres sauvegardes ; on en garde aussi une ici.
  docker compose exec -T db sh -c 'pg_dump -Fc "$0"' "$(grep '^DATABASE_URL=' .env | cut -d= -f2-)" > data/base.pgdump
else
  docker compose exec -T db pg_dump -U archfield -Fc archfield > data/base.pgdump
fi

# 2. Ancienne base (SQLite), tant qu'elle existe.
if [ -f data/archfield.db ]; then
  docker compose exec -T app node --no-warnings -e "new (require('node:sqlite').DatabaseSync)('/data/archfield.db').exec(\"VACUUM INTO '/data/backup.db'\")"
fi

# 3. Archive du jour : base + photos, documents et vocaux.
FILES=""
for f in base.pgdump backup.db core-files uploads web-push.json; do [ -e "data/$f" ] && FILES="$FILES $f"; done
# shellcheck disable=SC2086
tar -czf "backups/archfield-$DAY.tar.gz" -C data $FILES
chmod 600 "backups/archfield-$DAY.tar.gz"
rm -f data/backup.db data/base.pgdump
find backups -name 'archfield-*.tar.gz' -mtime +14 -delete
echo "Sauvegarde : backups/archfield-$DAY.tar.gz ($(du -h "backups/archfield-$DAY.tar.gz" | cut -f1))"

# 4. Copie hors du serveur (facultatif) : si rclone est configuré avec une destination « sauvegardes »
#    (Scaleway Object Storage, OVH Object Storage…), l'archive y est envoyée. Voir deploy/HEBERGEMENT.md.
if command -v rclone >/dev/null 2>&1 && rclone listremotes 2>/dev/null | grep -q "^sauvegardes:"; then
  rclone copy "backups/archfield-$DAY.tar.gz" sauvegardes:archfield-sauvegardes/ && echo "Copie hors du serveur : faite"
fi
