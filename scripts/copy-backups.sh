#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

mkdir -p backups exports
status_file="backups/copy-status.json"
target_file=".kyb-backup-copy-path"
if [ ! -s "$target_file" ]; then
  printf '{"lastCopyAt":null,"secondCopySucceeded":false}\n' > "$status_file"
  exit 1
fi

IFS= read -r target < "$target_file"
today="$(date '+%Y-%m-%d')"
month="${today:0:7}"
if [ "${today:8:2}" = "01" ] && [ "$(cat .kyb-export-month 2>/dev/null || true)" != "$month" ]; then
  if docker compose run --rm tools kyb export --scheduled; then
    printf '%s\n' "$month" > .kyb-export-month
  else
    printf '{"lastCopyAt":null,"secondCopySucceeded":false}\n' > "$status_file"
    exit 1
  fi
fi

if [ ! -d "$target" ]; then
  printf '{"lastCopyAt":null,"secondCopySucceeded":false}\n' > "$status_file"
  exit 1
fi

# "Export all data now" requests from the app are run through the tools container.
for req in backups/requests/export-*; do
  [ -e "$req" ] || continue
  if docker compose run --rm tools kyb export --scheduled; then
    rm -f "$req"
  fi
done

mkdir -p "$target/backups" "$target/exports"
rsync -a backups/ "$target/backups/"
rsync -a exports/ "$target/exports/"

while IFS= read -r -d '' source_file; do
  case "$source_file" in
    backups/*) destination="$target/backups/${source_file#backups/}" ;;
    exports/*) destination="$target/exports/${source_file#exports/}" ;;
    *) continue ;;
  esac
  if [ -f "$source_file" ] && [ -f "$destination" ]; then
    source_hash="$(shasum -a 256 "$source_file" | awk '{print $1}')"
    destination_hash="$(shasum -a 256 "$destination" | awk '{print $1}')"
    if [ "$source_hash" != "$destination_hash" ]; then
      printf '{"lastCopyAt":null,"secondCopySucceeded":false}\n' > "$status_file"
      exit 1
    fi
  fi
done < <(find backups exports -type f -print0)

copied_at="$(date '+%Y-%m-%dT%H:%M:%S%z')"
printf '{"lastCopyAt":"%s","secondCopySucceeded":true}\n' "$copied_at" > "$status_file"
