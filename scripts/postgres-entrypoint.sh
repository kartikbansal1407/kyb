#!/bin/sh
set -eu

major=19
for version_file in /var/lib/postgresql/*/docker/PG_VERSION "$PGDATA/PG_VERSION"; do
  [ -f "$version_file" ] || continue
  found="$(cat "$version_file")"
  if [ "$found" != "$major" ]; then
    printf 'Refusing to start PostgreSQL %s with data directory version %s.\n' "$major" "$found" >&2
    exit 1
  fi
done

exec /usr/local/bin/docker-entrypoint.sh "$@"
