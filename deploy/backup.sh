#!/usr/bin/env bash
# Резервная копия production-БД. Запуск на сервере из папки проекта или по cron:
#   ./deploy/backup.sh
# Хранит сжатые дампы в $BACKUP_DIR и удаляет копии старше $KEEP_DAYS дней.
set -euo pipefail
cd "$(dirname "$0")/.."

BACKUP_DIR=${BACKUP_DIR:-$HOME/aftertaste-backups}
KEEP_DAYS=${KEEP_DAYS:-14}
mkdir -p "$BACKUP_DIR"

file="$BACKUP_DIR/aftertaste-$(date +%Y%m%d-%H%M%S).sql.gz"
docker compose -f compose.yaml -f compose.prod.yaml exec -T database \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --no-privileges' \
  | gzip > "$file.tmp"
mv "$file.tmp" "$file"

find "$BACKUP_DIR" -name 'aftertaste-*.sql.gz' -mtime +"$KEEP_DAYS" -delete
echo "Бэкап готов: $file ($(du -h "$file" | cut -f1))"
