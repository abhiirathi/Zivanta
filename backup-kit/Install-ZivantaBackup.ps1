<#
  Zivanta backup installer
  - asks where to save backups (any drive or folder)
  - asks for the Zivanta login and checks it works
  - schedules a backup every day (and catches up if the PC was off at that time)
  - takes the first backup straight away
  Run it by double-clicking "Install Zivanta Backup.bat".
#>
$ErrorActionPreference = 'Stop'
$SupabaseUrl = 'https://mlpabdwevohjbmuoxvvi.supabase.co'
$PublishableKey = 'sb_publishable_2wbw9LyOdvjFOm0AvXf-KQ_oM3FQTcn'
$TaskName = 'Zivanta Daily Backup'

Write-Host ''
Write-Host '  Zivanta daily backup setup' -ForegroundColor Green
Write-Host '  --------------------------'
Write-Host ''

# 1. Backup folder
$default = if (Test-Path 'D:\') { 'D:\Zivanta Backups' } else { Join-Path $env:USERPROFILE 'Documents\Zivanta Backups' }
$folder = $null
try {
  Add-Type -AssemblyName System.Windows.Forms
  $dlg = New-Object System.Windows.Forms.FolderBrowserDialog
  $dlg.Description = 'Choose the folder where Zivanta backups will be saved every day'
  $dlg.ShowNewFolderButton = $true
  if ($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { $folder = $dlg.SelectedPath }
} catch { }
if (-not $folder) {
  $typed = Read-Host "Backup folder [$default]"
  $folder = if ([string]::IsNullOrWhiteSpace($typed)) { $default } else { $typed.Trim('"', ' ') }
}
New-Item -ItemType Directory -Force -Path $folder | Out-Null
Write-Host "  Backups will be saved in: $folder"

# 2. Login (checked before saving)
$username = Read-Host 'Zivanta username [zivanta]'
if ([string]::IsNullOrWhiteSpace($username)) { $username = 'zivanta' }
$username = $username.Trim().ToLower()
$securePw = Read-Host 'Zivanta password' -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePw)
$plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $body = @{ email = ('abhishek+zivanta.{0}@forbidn.in' -f $username); password = $plain } | ConvertTo-Json
  Invoke-RestMethod -Method Post -Uri "$SupabaseUrl/auth/v1/token?grant_type=password" -Headers @{ apikey = $PublishableKey } -ContentType 'application/json' -Body $body | Out-Null
  Write-Host '  Login OK' -ForegroundColor Green
} catch {
  Write-Host '  That username or password did not work. Nothing was installed.' -ForegroundColor Red
  Read-Host 'Press Enter to close'
  exit 1
}
$plain = $null

# 3. Time and retention
$time = Read-Host 'Daily backup time, 24-hour HH:mm [21:00]'
if ([string]::IsNullOrWhiteSpace($time)) { $time = '21:00' }
$keepDays = Read-Host 'Keep backups for how many days? 0 = keep forever [90]'
if ([string]::IsNullOrWhiteSpace($keepDays)) { $keepDays = '90' }

# 4. Install script + config (password encrypted for this Windows user only)
$installDir = Join-Path $env:LOCALAPPDATA 'ZivantaBackup'
New-Item -ItemType Directory -Force -Path $installDir | Out-Null
Copy-Item -Path (Join-Path $PSScriptRoot 'ZivantaBackup.ps1') -Destination $installDir -Force
$config = [ordered]@{
  supabaseUrl = $SupabaseUrl
  publishableKey = $PublishableKey
  username = $username
  passwordEncrypted = ($securePw | ConvertFrom-SecureString)
  backupFolder = $folder
  keepDays = [int]$keepDays
}
$config | ConvertTo-Json | Set-Content -Path (Join-Path $installDir 'config.json') -Encoding UTF8
$script = Join-Path $installDir 'ZivantaBackup.ps1'

# 5. Daily scheduled task (runs late if the PC was off at backup time)
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`""
$trigger = New-ScheduledTaskTrigger -Daily -At ([datetime]::ParseExact($time, 'HH:mm', $null))
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 1)
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Description 'Backs up all Zivanta clinic data to a local folder every day.' -Force | Out-Null
Write-Host "  Scheduled every day at $time" -ForegroundColor Green

# 6. Handy "back up now" shortcut inside the backup folder
$now = "@echo off`r`npowershell -NoProfile -ExecutionPolicy Bypass -File `"$script`"`r`npause`r`n"
Set-Content -Path (Join-Path $folder 'Back up Zivanta now.bat') -Value $now -Encoding ASCII

# 7. First backup
Write-Host ''
Write-Host '  Taking the first backup now...'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $script
Write-Host ''
if ($LASTEXITCODE -eq 0) {
  Write-Host "  All set. Backups are in $folder" -ForegroundColor Green
} else {
  Write-Host "  The first backup failed. See backup-log.txt in $folder" -ForegroundColor Red
}
Read-Host 'Press Enter to close'
