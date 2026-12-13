# Removes the daily Zivanta backup schedule. Backup files already saved are kept.
Unregister-ScheduledTask -TaskName 'Zivanta Daily Backup' -Confirm:$false -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force (Join-Path $env:LOCALAPPDATA 'ZivantaBackup') -ErrorAction SilentlyContinue
Write-Host 'Daily backup removed. Existing backup files were kept.' -ForegroundColor Green
Read-Host 'Press Enter to close'
