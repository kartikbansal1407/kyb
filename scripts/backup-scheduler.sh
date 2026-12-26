#!/bin/bash
set -euo pipefail

mkdir -p "$KYB_BACKUPS_DIR" "$KYB_EXPORTS_DIR"
last_audit_id=""
last_daily=""

take_backup() {
  local is_daily="${1:-false}"
  local now stamp file temp snapshot manifest_rows totals_json
  now="$(date '+%Y-%m-%d-%H%M')"
  stamp="$(date '+%Y-%m-%dT%H:%M:%S%z')"
  file="$KYB_BACKUPS_DIR/kyb-$now.dump"
  temp="$file.partial"
  coproc SNAPSHOT_HOLDER psql -X -qAt -v ON_ERROR_STOP=1
  local snapshot_reader="${SNAPSHOT_HOLDER[0]}"
  local snapshot_writer="${SNAPSHOT_HOLDER[1]}"
  printf '\\o /dev/null\nSELECT pg_advisory_lock(7162026, 1);\n\\o\n' >&"$snapshot_writer"

  if [ -e "$file" ]; then
    if [ "$is_daily" = "true" ]; then last_daily="$(date '+%Y-%m-%d')"; fi
    printf '\\q\n' >&"$snapshot_writer"
    exec {snapshot_writer}>&-
    wait "$SNAPSHOT_HOLDER_PID"
    return 0
  fi

  local current_audit_id
  current_audit_id="$(psql -Atqc 'SELECT id::text FROM "AuditLog" ORDER BY "createdAt" DESC, id DESC LIMIT 1')"
  if [ "$current_audit_id" = "$last_audit_id" ] && [ "$is_daily" != "true" ]; then
    printf '\\q\n' >&"$snapshot_writer"
    exec {snapshot_writer}>&-
    wait "$SNAPSHOT_HOLDER_PID"
    return 0
  fi

  printf 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;\nSELECT pg_export_snapshot();\n' >&"$snapshot_writer"
  IFS= read -r -u "$snapshot_reader" snapshot
  if [[ ! "$snapshot" =~ ^[0-9A-Fa-f-]+$ ]]; then
    printf 'PostgreSQL returned an invalid exported snapshot.\n' >&2
    return 1
  fi

  if ! pg_dump --format=custom --snapshot="$snapshot" --file="$temp"; then
    rm -f "$temp"
    return 1
  fi
  if ! pg_restore --list "$temp" >/dev/null; then
    rm -f "$temp"
    return 1
  fi

  manifest_rows="$(psql -X -qAt -F $'\t' -v ON_ERROR_STOP=1 -v snapshot="$snapshot" <<'SQL'
BEGIN ISOLATION LEVEL REPEATABLE READ;
SET TRANSACTION SNAPSHOT :'snapshot';
SELECT format('SELECT %L, COUNT(*)::text FROM %I.%I', schemaname || '.' || tablename, schemaname, tablename)
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename
\gexec
COMMIT;
SQL
)"
  totals_json="$(psql -X -qAt -v ON_ERROR_STOP=1 -v snapshot="$snapshot" <<'SQL'
BEGIN ISOLATION LEVEL REPEATABLE READ;
SET TRANSACTION SNAPSHOT :'snapshot';
\i /usr/local/bin/kyb-backup-totals.sql
COMMIT;
SQL
)"
  printf 'COMMIT;\n' >&"$snapshot_writer"
  exec {snapshot_writer}>&-
  wait "$SNAPSHOT_HOLDER_PID"

  local manifest="$file.manifest.json"
  local row_file="$file.manifest.rows"
  local totals_file="$file.manifest.totals"
  local rows_json="{}"
  local first=1
  while IFS=$'\t' read -r table count; do
    [ -n "$table" ] || continue
    if [ "$first" -eq 1 ]; then
      rows_json="{\"$table\":$count"
      first=0
    else
      rows_json="$rows_json,\"$table\":$count"
    fi
  done <<< "$manifest_rows"
  if [ "$first" -eq 0 ]; then rows_json="$rows_json}"; fi

  printf '%s\n' "$manifest_rows" > "$row_file.partial"
  printf '%s\n' "$totals_json" > "$totals_file.partial"
  printf '{"createdAt":"%s","rowCounts":%s,"totals":%s}\n' "$stamp" "$rows_json" "$totals_json" > "$manifest.partial"
  mv "$temp" "$file"
  mv "$row_file.partial" "$row_file"
  mv "$totals_file.partial" "$totals_file"
  mv "$manifest.partial" "$manifest"
  sha256sum "$file" | awk '{print $1 "  " substr($0, index($0, $2))}' > "$file.sha256"
  printf '{"lastBackupAt":"%s","verified":true,"secondCopySucceeded":false}\n' "$stamp" > "$KYB_BACKUPS_DIR/last-backup.json"
  last_audit_id="$current_audit_id"
  if [ "$is_daily" = "true" ]; then last_daily="$(date '+%Y-%m-%d')"; fi
  apply_retention
  printf 'Backup verified: %s\n' "$(basename "$file")"
}

# Retention only runs after a backup passed its check. Hourly backups are kept
# for 2 days, daily (21:00) backups for 90 days, and the last daily of each
# month forever. A failed backup never reaches this function.
apply_retention() {
  local dir="$KYB_BACKUPS_DIR"
  local now_epoch cutoff_hourly cutoff_daily
  now_epoch="$(date '+%s')"
  cutoff_hourly=$((now_epoch - 2 * 86400))
  cutoff_daily=$((now_epoch - 90 * 86400))

  local -A is_monthly=()
  local file base stamp month

  while IFS= read -r file; do
    [ -n "$file" ] || continue
    base="$(basename "$file")"
    case "$base" in
      kyb-*-2100.dump)
        stamp="${base#kyb-}"
        stamp="${stamp%.dump}"
        month="${stamp:0:7}"
        # Files are sorted chronologically, so the last daily of each month wins.
        is_monthly["$month"]="$base"
        ;;
    esac
  done < <(find "$dir" -maxdepth 1 -type f -name 'kyb-*.dump' -print | sort)

  while IFS= read -r file; do
    [ -n "$file" ] || continue
    base="$(basename "$file")"
    case "$base" in kyb-*.dump) ;; *) continue ;; esac
    stamp="${base#kyb-}"
    stamp="${stamp%.dump}"
    local ymd="${stamp:0:10}" hhmm="${stamp:11:4}" stamp_epoch keep=0
    stamp_epoch="$(TZ=Asia/Kolkata date -d "${ymd} ${hhmm:0:2}:${hhmm:2:2}:00" '+%s')"
    if [ "$hhmm" = "2100" ] && [ "${is_monthly[${stamp:0:7}]:-}" = "$base" ]; then
      keep=1
    elif [ "$hhmm" = "2100" ]; then
      if [ "$stamp_epoch" -ge "$cutoff_daily" ]; then keep=1; fi
    else
      if [ "$stamp_epoch" -ge "$cutoff_hourly" ]; then keep=1; fi
    fi
    if [ "$keep" -eq 0 ]; then
      rm -f "$file" "$file.sha256" "$file.manifest.json" "$file.manifest.rows" "$file.manifest.totals"
    fi
  done < <(find "$dir" -maxdepth 1 -type f -name 'kyb-*.dump' -print | sort)
}

# A "Back up now" request from the app drops a file under backups/requests.
process_backup_requests() {
  local req_dir="$KYB_BACKUPS_DIR/requests"
  [ -d "$req_dir" ] || return 0
  local req
  for req in "$req_dir"/backup-*; do
    [ -e "$req" ] || continue
    if take_backup true; then
      rm -f "$req"
    fi
  done
}

verify_restore() {
  local file="$1"
  local expected_rows="$file.manifest.rows"
  local expected_totals="$file.manifest.totals"
  local scratch scratch_port table count schema table_name actual
  scratch="$(mktemp -d)"
  scratch_port=$((55000 + ($$ % 9000)))

  if ! initdb -D "$scratch/data" --username=postgres --auth-local=trust --auth-host=trust --no-instructions >/dev/null; then
    rm -rf "$scratch"
    return 1
  fi
  if ! pg_ctl -D "$scratch/data" -o "-h 127.0.0.1 -p $scratch_port -F" -w start >/dev/null; then
    rm -rf "$scratch"
    return 1
  fi
  if ! createdb -h 127.0.0.1 -p "$scratch_port" -U postgres kyb_verify; then
    pg_ctl -D "$scratch/data" -m immediate -w stop >/dev/null || true
    rm -rf "$scratch"
    return 1
  fi
  if ! pg_restore --exit-on-error --no-owner --no-acl -h 127.0.0.1 -p "$scratch_port" -U postgres -d kyb_verify "$file"; then
    pg_ctl -D "$scratch/data" -m immediate -w stop >/dev/null || true
    rm -rf "$scratch"
    return 1
  fi

  while IFS=$'\t' read -r table count; do
    [ -n "$table" ] || continue
    schema="${table%%.*}"
    table_name="${table#*.}"
    actual="$(psql -X -qAt -h 127.0.0.1 -p "$scratch_port" -U postgres -d kyb_verify \
      -c "SELECT COUNT(*)::text FROM \"$schema\".\"$table_name\"")" || actual=""
    if [ "$actual" != "$count" ] && [ "$table" != "public._prisma_migrations" ]; then
      pg_ctl -D "$scratch/data" -m fast -w stop >/dev/null || true
      rm -rf "$scratch"
      return 1
    fi
  done < "$expected_rows"

  psql -X -qAt -h 127.0.0.1 -p "$scratch_port" -U postgres -d kyb_verify \
    -f /usr/local/bin/kyb-backup-totals.sql > "$scratch/actual-totals.json" || {
    pg_ctl -D "$scratch/data" -m fast -w stop >/dev/null || true
    rm -rf "$scratch"
    return 1
  }
  if ! node /usr/local/bin/kyb-compare-json.mjs "$expected_totals" "$scratch/actual-totals.json"; then
    pg_ctl -D "$scratch/data" -m fast -w stop >/dev/null || true
    rm -rf "$scratch"
    return 1
  fi

  pg_ctl -D "$scratch/data" -m fast -w stop >/dev/null
  rm -rf "$scratch"
  printf '{"lastRestoreCheckAt":"%s","passed":true}\n' "$(date '+%Y-%m-%dT%H:%M:%S%z')" > "$KYB_BACKUPS_DIR/restore-status.json"
}

while true; do
  current_day="$(date '+%Y-%m-%d')"
  current_time="$(date '+%H%M')"
  if [ "$current_time" = "2100" ] && [ "$current_day" != "$last_daily" ]; then
    take_backup true
    latest="$(find "$KYB_BACKUPS_DIR" -maxdepth 1 -type f -name 'kyb-*.dump' -print | sort | tail -n 1)"
    if verify_restore "$latest"; then
      :
    else
      printf '{"lastRestoreCheckAt":"%s","passed":false}\n' "$(date '+%Y-%m-%dT%H:%M:%S%z')" > "$KYB_BACKUPS_DIR/restore-status.json"
    fi
  elif [ "$(date '+%M')" = "00" ]; then
    take_backup
  fi
  process_backup_requests
  sleep 30
done
