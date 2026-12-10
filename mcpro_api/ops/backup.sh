#!/usr/bin/env bash
set -euo pipefail
umask 077

: "${MCPRO_MYSQL_OPTIONS:?Set the path to the protected MySQL option file}"
: "${MCPRO_BACKUP_CERT:?Set the path to the public backup certificate}"
: "${MCPRO_DB_NAME:?Set the database to back up}"
: "${MCPRO_BACKUP_DIR:?Set the directory for encrypted backups}"
mkdir -p "$MCPRO_BACKUP_DIR"
backup_path="$MCPRO_BACKUP_DIR/$MCPRO_DB_NAME-$(date -u +%Y%m%dT%H%M%SZ).sql.gz.cms"
pending=$(mktemp "$MCPRO_BACKUP_DIR/.backup.XXXXXX")
trap 'rm -f "$pending"' EXIT
mysqldump --defaults-extra-file="$MCPRO_MYSQL_OPTIONS" --single-transaction --quick \
  --no-tablespaces --set-gtid-purged=OFF --skip-add-drop-table "$MCPRO_DB_NAME" |
  gzip -c | openssl cms -encrypt -binary -stream -aes-256-gcm -outform DER -out "$pending" "$MCPRO_BACKUP_CERT"
mv -n "$pending" "$backup_path"
printf '%s\n' "$backup_path"
