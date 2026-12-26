$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$CommandName = if ($args.Count -gt 0) { $args[0] } else { "status" }
$CommandArgs = if ($args.Count -gt 1) { $args[1..($args.Count - 1)] } else { @() }

$Random = [System.Security.Cryptography.RandomNumberGenerator]::Create()
function New-Secret {
  $Bytes = New-Object byte[] 32
  $Random.GetBytes($Bytes)
  return [Convert]::ToHexString($Bytes).ToLowerInvariant()
}

function Assert-LastExit([string]$Message) {
  if ($LASTEXITCODE -ne 0) { throw $Message }
}

if ($CommandName -eq "init-env" -and -not (Test-Path ".env")) {
  @(
    "KYB_PORT=8080"
    "SESSION_SECRET=$(New-Secret)"
    "KYB_OWNER_PASSWORD=$(New-Secret)"
    "KYB_APP_PASSWORD=$(New-Secret)"
    "KYB_BACKUP_PASSWORD=$(New-Secret)"
    "TZ=Asia/Kolkata"
  ) | Set-Content -Path ".env" -Encoding ascii
}
if ($CommandName -eq "init-env") {
  Write-Output "KYB environment secrets are ready in .env."
  exit 0
}

if ($CommandName -eq "setup") {
  if (-not (Test-Path ".env")) { & $PSCommandPath init-env }
  if (-not (Test-Path ".kyb-backup-copy-path")) {
    $BackupCopy = Read-Host "Second backup folder (absolute path)"
    if (-not [System.IO.Path]::IsPathRooted($BackupCopy)) { throw "Use an absolute folder path." }
    if ($BackupCopy -match '[$"\\\r\n]') { throw "Folder path contains unsupported characters." }
    New-Item -ItemType Directory -Force -Path $BackupCopy | Out-Null
    $BackupCopy | Set-Content ".kyb-backup-copy-path" -Encoding utf8
    "KYB_BACKUP_COPY_DIR=`"$BackupCopy`"" | Add-Content ".env" -Encoding ascii
  }
  docker volume create kyb_pgdata | Out-Null
}

if ($CommandName -eq "set-backup-copy") {
  $BackupCopy = $CommandArgs[0]
  if (-not $BackupCopy -or -not [System.IO.Path]::IsPathRooted($BackupCopy)) {
    throw "Usage: kyb set-backup-copy <absolute folder>"
  }
  if ($BackupCopy -match '[$"\\\r\n]') { throw "Folder path contains unsupported characters." }
  New-Item -ItemType Directory -Force -Path $BackupCopy | Out-Null
  $BackupCopy | Set-Content ".kyb-backup-copy-path" -Encoding utf8
  "KYB_BACKUP_COPY_DIR=`"$BackupCopy`"" | Add-Content ".env" -Encoding ascii
}

if ($CommandName -eq "update") {
  if (-not (Test-Path ".env")) { throw "Run kyb init-env first." }
  if (-not (Test-Path ".git")) { throw "Updates need a git checkout in this folder. Replace the folder with the new release instead." }
  if ((Read-Host "Type YES to confirm") -ne "YES") { throw "Cancelled." }
  git pull --ff-only
  Assert-LastExit "git pull failed."
  docker compose run --rm -e KYB_CONFIRM=YES tools kyb backup
  Assert-LastExit "Backup failed; update stopped before changing anything."
  $Latest = Get-ChildItem -Path "backups" -Filter "kyb-*.dump" -File | Sort-Object Name | Select-Object -Last 1
  if (-not $Latest) { throw "No backup file was found; update stopped." }

  $HadPrevious = $false
  docker image inspect kyb-app:local *> $null
  if ($LASTEXITCODE -eq 0) {
    docker image tag kyb-app:local kyb-app:previous
    $HadPrevious = $true
  }

  $Ready = $true
  docker compose build app tools backup
  if ($LASTEXITCODE -ne 0) { $Ready = $false }
  if ($Ready) { docker compose stop app; if ($LASTEXITCODE -ne 0) { $Ready = $false } }
  if ($Ready) { docker compose run --rm -e KYB_CONFIRM=YES tools kyb migrate; if ($LASTEXITCODE -ne 0) { $Ready = $false } }

  if ($Ready) {
    docker compose up -d app backup
    & "$PSScriptRoot/scripts/copy-backups.ps1"
    Write-Output "Update complete."
    exit 0
  }

  Write-Output "Update failed. Rolling back and restoring the backup..."
  docker compose stop app backup *> $null
  if ($HadPrevious) { docker image tag kyb-app:previous kyb-app:local }
  docker compose run --rm -e KYB_CONFIRM=YES tools kyb restore $Latest.Name
  if ($LASTEXITCODE -ne 0) { Write-Output "Automatic restore failed. Run .\kyb.ps1 restore manually." }
  docker compose up -d app backup
  exit 1
}

if ($CommandName -eq "reset-db-passwords") {
  if (-not (Test-Path ".env")) { throw "Run kyb init-env first." }
  if ((Read-Host "Type YES to confirm") -ne "YES") { throw "Cancelled." }

  $PreviousEnv = ".env.previous-db-passwords"
  if (-not (Test-Path $PreviousEnv)) { Copy-Item ".env" $PreviousEnv -Force }
  $PreviousOwner = (Get-Content $PreviousEnv | Where-Object { $_ -like "KYB_OWNER_PASSWORD=*" } | Select-Object -First 1)
  if (-not $PreviousOwner) { throw "The previous .env has no owner password. Cannot reset safely." }
  $PreviousOwner = $PreviousOwner.Substring("KYB_OWNER_PASSWORD=".Length)

  $Owner = New-Secret
  $App = New-Secret
  $Backup = New-Secret
  $Lines = Get-Content ".env" | Where-Object { $_ -notmatch '^KYB_(OWNER|APP|BACKUP)_PASSWORD=' }
  $Lines += "KYB_OWNER_PASSWORD=$Owner"
  $Lines += "KYB_APP_PASSWORD=$App"
  $Lines += "KYB_BACKUP_PASSWORD=$Backup"
  $Lines | Set-Content ".env" -Encoding ascii

  docker compose run --rm -e KYB_CONFIRM=YES `
    -e "KYB_NEW_OWNER_PASSWORD=$Owner" `
    -e "KYB_NEW_APP_PASSWORD=$App" `
    -e "KYB_NEW_BACKUP_PASSWORD=$Backup" `
    -e "KYB_PREVIOUS_DATABASE_URL=postgresql://kyb_owner:${PreviousOwner}@db:5432/kyb?schema=public" `
    tools kyb apply-db-passwords
  if ($LASTEXITCODE -eq 0) {
    Remove-Item $PreviousEnv -Force
    docker compose up -d db app backup
    Write-Output "Database role passwords changed. .env updated and services restarted."
    exit 0
  }

  Copy-Item $PreviousEnv ".env" -Force
  Remove-Item $PreviousEnv -Force
  Write-Output "Password reset failed. Previous .env restored; no passwords were changed."
  exit 1
}

if ($CommandName -eq "restore" -and $CommandArgs.Count -gt 0 -and $CommandArgs[0] -ne "--cleanup") {
  docker compose stop app backup
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  docker compose run --rm tools kyb $CommandName @CommandArgs
  $RestoreExitCode = $LASTEXITCODE
  docker compose up -d app backup
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  exit $RestoreExitCode
}

docker compose run --rm tools kyb $CommandName @CommandArgs
if ($LASTEXITCODE -eq 0 -and $CommandName -eq "setup") {
  New-Item -ItemType Directory -Force -Path "backups", "exports" | Out-Null
  docker compose up -d app backup
}
if ($LASTEXITCODE -eq 0 -and ($CommandName -eq "setup" -or $CommandName -eq "set-backup-copy" -or $CommandName -eq "backup" -or $CommandName -eq "export")) {
  if ($CommandName -eq "backup" -or $CommandName -eq "export") {
    & "$PSScriptRoot/scripts/copy-backups.ps1"
  } else {
    & "$PSScriptRoot/scripts/install-copy-job.ps1"
  }
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
if ($LASTEXITCODE -eq 0 -and $CommandName -eq "setup") {
  & $PSCommandPath backup
  exit $LASTEXITCODE
}
exit $LASTEXITCODE
