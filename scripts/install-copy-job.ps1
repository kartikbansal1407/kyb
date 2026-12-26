$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
$ScriptPath = Join-Path $PSScriptRoot "copy-backups.ps1"
$Action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$ScriptPath`""
$Every15Minutes = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 15)
$AtLogon = New-ScheduledTaskTrigger -AtLogOn
Register-ScheduledTask -TaskName "KYB Backup Copy" -Action $Action -Trigger @($Every15Minutes, $AtLogon) -Force | Out-Null
& $ScriptPath
