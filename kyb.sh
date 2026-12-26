#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

command="${1:-status}"
if [ "$#" -gt 0 ]; then shift; fi

confirm_host() {
  read -r -p "Type YES to confirm: " answer
  [ "$answer" = "YES" ] || { printf 'Cancelled.\n' >&2; exit 1; }
}

if [ "$command" = "init-env" ] && [ ! -f .env ]; then
  umask 077
  {
    printf 'KYB_PORT=8080\n'
    printf 'SESSION_SECRET=%s\n' "$(openssl rand -hex 32)"
    printf 'KYB_OWNER_PASSWORD=%s\n' "$(openssl rand -hex 32)"
    printf 'KYB_APP_PASSWORD=%s\n' "$(openssl rand -hex 32)"
    printf 'KYB_BACKUP_PASSWORD=%s\n' "$(openssl rand -hex 32)"
    printf 'TZ=Asia/Kolkata\n'
  } > .env
  chmod 600 .env
fi
if [ "$command" = "init-env" ]; then
  printf 'KYB environment secrets are ready in .env.\n'
  exit 0
fi

if [ "$command" = "setup" ]; then
  [ -f .env ] || "$0" init-env
  if [ ! -s .kyb-backup-copy-path ]; then
    read -r -p "Second backup folder (absolute path): " backup_copy
    case "$backup_copy" in
      /*) ;;
      *) printf 'Use an absolute folder path.\n' >&2; exit 1 ;;
    esac
    case "$backup_copy" in
      *'$'*|*'"'*|*'\'*|*$'\n'*) printf 'Folder path contains unsupported characters.\n' >&2; exit 1 ;;
    esac
    mkdir -p "$backup_copy"
    printf '%s\n' "$backup_copy" > .kyb-backup-copy-path
    printf 'KYB_BACKUP_COPY_DIR="%s"\n' "$backup_copy" >> .env
  fi
  docker volume create kyb_pgdata >/dev/null
fi

if [ "$command" = "set-backup-copy" ]; then
  backup_copy="${1:-}"
  case "$backup_copy" in
    /*) ;;
    *) printf 'Usage: kyb set-backup-copy <absolute folder>\n' >&2; exit 1 ;;
  esac
  case "$backup_copy" in
    *'$'*|*'"'*|*'\'*|*$'\n'*) printf 'Folder path contains unsupported characters.\n' >&2; exit 1 ;;
  esac
  mkdir -p "$backup_copy"
  printf '%s\n' "$backup_copy" > .kyb-backup-copy-path
  printf 'KYB_BACKUP_COPY_DIR="%s"\n' "$backup_copy" >> .env
fi

if [ "$command" = "update" ]; then
  [ -f .env ] || { printf 'Run kyb init-env first.\n' >&2; exit 1; }
  [ -d .git ] || { printf 'Updates need a git checkout in this folder. Replace the folder with the new release instead.\n' >&2; exit 1; }
  confirm_host
  git pull --ff-only
  mkdir -p backups
  docker compose run --rm -e KYB_CONFIRM=YES tools kyb backup || { printf 'Backup failed; update stopped before changing anything.\n' >&2; exit 1; }
  latest="$(ls backups/kyb-*.dump 2>/dev/null | sort | tail -n 1)"
  [ -n "$latest" ] || { printf 'No backup file was found; update stopped.\n' >&2; exit 1; }

  had_previous=0
  if docker image inspect kyb-app:local >/dev/null 2>&1; then
    docker image tag kyb-app:local kyb-app:previous
    had_previous=1
  fi

  if docker compose build app tools backup \
    && docker compose stop app \
    && docker compose run --rm -e KYB_CONFIRM=YES tools kyb migrate; then
    docker compose up -d app backup
    scripts/copy-backups.sh || true
    printf 'Update complete.\n'
    exit 0
  fi

  printf 'Update failed. Rolling back and restoring the backup...\n' >&2
  docker compose stop app backup >/dev/null 2>&1 || true
  if [ "$had_previous" = "1" ]; then docker image tag kyb-app:previous kyb-app:local; fi
  docker compose run --rm -e KYB_CONFIRM=YES tools kyb restore "$(basename "$latest")" \
    || printf 'Automatic restore failed. Run kyb restore manually.\n' >&2
  docker compose up -d app backup || true
  exit 1
fi

if [ "$command" = "reset-db-passwords" ]; then
  [ -f .env ] || { printf 'Run kyb init-env first.\n' >&2; exit 1; }
  confirm_host

  previous_env=".env.previous-db-passwords"
  if [ ! -f "$previous_env" ]; then
    cp .env "$previous_env"
  fi
  chmod 600 "$previous_env"
  previous_owner="$(grep -E '^KYB_OWNER_PASSWORD=' "$previous_env" | head -n 1 | cut -d= -f2-)"
  [ -n "$previous_owner" ] || { printf 'The previous .env has no owner password. Cannot reset safely.\n' >&2; exit 1; }

  owner="$(openssl rand -hex 32)"
  app="$(openssl rand -hex 32)"
  backup="$(openssl rand -hex 32)"
  tmp="$(mktemp)"
  grep -Ev '^(KYB_OWNER_PASSWORD|KYB_APP_PASSWORD|KYB_BACKUP_PASSWORD)=' .env > "$tmp" || true
  {
    printf 'KYB_OWNER_PASSWORD=%s\n' "$owner"
    printf 'KYB_APP_PASSWORD=%s\n' "$app"
    printf 'KYB_BACKUP_PASSWORD=%s\n' "$backup"
  } >> "$tmp"
  chmod 600 "$tmp"
  mv "$tmp" .env

  if docker compose run --rm -e KYB_CONFIRM=YES \
    -e "KYB_NEW_OWNER_PASSWORD=$owner" \
    -e "KYB_NEW_APP_PASSWORD=$app" \
    -e "KYB_NEW_BACKUP_PASSWORD=$backup" \
    -e "KYB_PREVIOUS_DATABASE_URL=postgresql://kyb_owner:${previous_owner}@db:5432/kyb?schema=public" \
    tools kyb apply-db-passwords; then
    rm -f "$previous_env"
    docker compose up -d db app backup
    printf 'Database role passwords changed. .env updated and services restarted.\n'
    exit 0
  fi

  mv "$previous_env" .env
  chmod 600 .env
  printf 'Password reset failed. Previous .env restored; no passwords were changed.\n' >&2
  exit 1
fi

if [ "$command" = "restore" ] && [ -n "${1:-}" ] && [ "$1" != "--cleanup" ]; then
  docker compose stop app backup
  if docker compose run --rm tools kyb "$command" "$@"; then
    result=0
  else
    result=$?
  fi
  docker compose up -d app backup
  exit "$result"
fi

docker compose run --rm tools kyb "$command" "$@"
if [ "$command" = "setup" ]; then
  mkdir -p backups exports
  docker compose up -d app backup
fi
if [ "$command" = "setup" ] || [ "$command" = "set-backup-copy" ]; then
  scripts/install-copy-job.sh
elif [ "$command" = "backup" ] || [ "$command" = "export" ]; then
  scripts/copy-backups.sh
fi
if [ "$command" = "setup" ]; then
  "$0" backup
fi
