#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
script_path="$(pwd)/scripts/copy-backups.sh"

case "$(uname -s)" in
  Darwin)
    agent="$HOME/Library/LaunchAgents/com.kyb.backup-copy.plist"
    mkdir -p "$(dirname "$agent")"
    cat > "$agent" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.kyb.backup-copy</string>
  <key>ProgramArguments</key><array><string>$script_path</string></array>
  <key>RunAtLoad</key><true/>
  <key>StartInterval</key><integer>900</integer>
  <key>StandardOutPath</key><string>$PWD/backups/copy-job.log</string>
  <key>StandardErrorPath</key><string>$PWD/backups/copy-job.log</string>
</dict></plist>
EOF
    launchctl unload "$agent" >/dev/null 2>&1 || true
    launchctl load "$agent"
    ;;
  Linux)
    entry="*/15 * * * * $script_path"
    (crontab -l 2>/dev/null | grep -vF "$script_path" || true; printf '%s\n@reboot %s\n' "$entry" "$script_path") | crontab -
    ;;
  *)
    printf 'Host copy job requires Windows, macOS or Linux.\n' >&2
    exit 1
    ;;
esac

"$script_path"
