$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
$StatusFile = Join-Path $PWD "backups/copy-status.json"
$TargetFile = Join-Path $PWD ".kyb-backup-copy-path"

if (-not (Test-Path $TargetFile)) {
  '{"lastCopyAt":null,"secondCopySucceeded":false}' | Set-Content $StatusFile -Encoding ascii
  exit 1
}
$Target = (Get-Content $TargetFile -Raw).Trim()
$Today = Get-Date -Format "yyyy-MM-dd"
$Month = Get-Date -Format "yyyy-MM"
$MonthFile = Join-Path $PWD ".kyb-export-month"
$PreviousMonth = if (Test-Path $MonthFile) { (Get-Content $MonthFile -Raw).Trim() } else { "" }
if ($Today.EndsWith("-01") -and $PreviousMonth -ne $Month) {
  docker compose run --rm tools kyb export --scheduled
  if ($LASTEXITCODE -ne 0) {
    '{"lastCopyAt":null,"secondCopySucceeded":false}' | Set-Content $StatusFile -Encoding ascii
    exit $LASTEXITCODE
  }
  $Month | Set-Content $MonthFile -Encoding ascii
}
if (-not (Test-Path $Target -PathType Container)) {
  '{"lastCopyAt":null,"secondCopySucceeded":false}' | Set-Content $StatusFile -Encoding ascii
  exit 1
}

foreach ($Folder in @("backups", "exports")) {
  $Source = Join-Path $PWD $Folder
  $Destination = Join-Path $Target $Folder
  New-Item -ItemType Directory -Force -Path $Destination | Out-Null
  if (Test-Path $Source) {
    & robocopy $Source $Destination /E /XO /XN /COPY:DAT /R:2 /W:2 | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "Copy failed for $Folder" }
  }
}

foreach ($Source in Get-ChildItem (Join-Path $PWD "backups"), (Join-Path $PWD "exports") -File -Recurse) {
  $Relative = $Source.FullName.Substring($PWD.Path.Length + 1)
  $Destination = Join-Path $Target $Relative
  if ((Get-FileHash $Source.FullName -Algorithm SHA256).Hash -ne (Get-FileHash $Destination -Algorithm SHA256).Hash) {
    '{"lastCopyAt":null,"secondCopySucceeded":false}' | Set-Content $StatusFile -Encoding ascii
    throw "Copy verification failed"
  }
}

@{ lastCopyAt = (Get-Date).ToString("o"); secondCopySucceeded = $true } |
  ConvertTo-Json -Compress | Set-Content $StatusFile -Encoding ascii
