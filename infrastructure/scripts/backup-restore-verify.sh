#!/usr/bin/env bash
set -euo pipefail

# Verifies PostgreSQL 17 backup & restoration against a disposable scratch database
DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-5432}"
DB_USER="${DB_USER:-minimyths}"
DB_PASSWORD="${DB_PASSWORD:-minimyths_dev}"
SOURCE_DB="${SOURCE_DB:-minimyths_community}"
RESTORE_DB="${RESTORE_DB:-minimyths_restore_verify}"
CONTAINER_NAME="${PG_CONTAINER:-mini-myths-pg17}"
DUMP_FILE="/tmp/minimyths_backup_verify.dump"

export PGPASSWORD="$DB_PASSWORD"

run_pg_dump() {
  if docker ps --format '{{.Names}}' 2>/dev/null | grep -qx "$CONTAINER_NAME"; then
    docker exec -e PGPASSWORD="$DB_PASSWORD" "$CONTAINER_NAME" pg_dump -U "$DB_USER" -Fc "$SOURCE_DB" > "$DUMP_FILE"
  else
    pg_dump -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -Fc -f "$DUMP_FILE" "$SOURCE_DB"
  fi
}

run_pg_restore() {
  if docker ps --format '{{.Names}}' 2>/dev/null | grep -qx "$CONTAINER_NAME"; then
    docker exec -i -e PGPASSWORD="$DB_PASSWORD" "$CONTAINER_NAME" pg_restore -U "$DB_USER" -d "$RESTORE_DB" --no-owner --no-privileges < "$DUMP_FILE"
  else
    pg_restore -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$RESTORE_DB" --no-owner --no-privileges "$DUMP_FILE"
  fi
}

echo "[1/4] Creating compressed custom-format pg_dump of $SOURCE_DB..."
run_pg_dump

echo "[2/4] Recreating disposable verification database $RESTORE_DB..."
psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d postgres -c "DROP DATABASE IF EXISTS $RESTORE_DB;"
psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d postgres -c "CREATE DATABASE $RESTORE_DB;"

echo "[3/4] Restoring backup into $RESTORE_DB..."
run_pg_restore

echo "[4/4] Verifying row counts match between $SOURCE_DB and $RESTORE_DB..."
SRC_CHARS=$(psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$SOURCE_DB" -tAc "SELECT COUNT(*) FROM characters;")
RST_CHARS=$(psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$RESTORE_DB" -tAc "SELECT COUNT(*) FROM characters;")
SRC_EVENTS=$(psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$SOURCE_DB" -tAc "SELECT global_progress FROM seasonal_events LIMIT 1;")
RST_EVENTS=$(psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$RESTORE_DB" -tAc "SELECT global_progress FROM seasonal_events LIMIT 1;")

if [[ "$SRC_CHARS" != "$RST_CHARS" || "$SRC_EVENTS" != "$RST_EVENTS" ]]; then
  echo "RESTORE VERIFICATION FAILED: mismatch in counts" >&2
  exit 1
fi

psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d postgres -c "DROP DATABASE IF EXISTS $RESTORE_DB;"
rm -f "$DUMP_FILE"
echo "PASS: Backup & restore verified cleanly (characters=$RST_CHARS, global_progress=$RST_EVENTS)"
