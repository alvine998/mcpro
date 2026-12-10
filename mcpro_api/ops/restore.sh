#!/usr/bin/env bash
set -euo pipefail
umask 077

: "${MCPRO_MYSQL_OPTIONS:?Set the path to the protected restore MySQL option file}"
: "${MCPRO_BACKUP_CERT:?Set the path to the backup certificate}"
: "${MCPRO_BACKUP_KEY:?Set the path to the private recovery key}"
: "${MCPRO_RESTORE_DB:?Set the name of an existing empty recovery database}"
archive=${1:?Pass the encrypted backup to restore}
[[ "$MCPRO_RESTORE_DB" =~ ^[A-Za-z0-9_]+$ ]] || { printf '%s\n' 'Invalid recovery database name.' >&2; exit 1; }
mysql_args=(--defaults-extra-file="$MCPRO_MYSQL_OPTIONS" --database="$MCPRO_RESTORE_DB")
[[ -z "$(mysql "${mysql_args[@]}" --batch --skip-column-names -e 'SHOW TABLES')" ]] ||
  { printf '%s\n' 'Recovery database must be empty.' >&2; exit 1; }
verified=$(mktemp "${TMPDIR:-/tmp}/mcpro-restore.XXXXXX")
trap 'rm -f "$verified"' EXIT
openssl cms -decrypt -binary -inform DER -in "$archive" -recip "$MCPRO_BACKUP_CERT" -inkey "$MCPRO_BACKUP_KEY" -out "$verified"
gzip -t "$verified"
gzip -dc "$verified" | mysql "${mysql_args[@]}"
