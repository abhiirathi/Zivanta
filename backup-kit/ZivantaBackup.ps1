<#
  Zivanta daily backup
  Signs in with the clinic login, downloads every table and saves a dated ZIP
  (JSON + CSV for each table) into the backup folder chosen during install.
  Old backups beyond the "keepDays" setting are deleted. A log is kept in backup-log.txt.
  Settings live in config.json next to this script (written by Install-ZivantaBackup.ps1).
#>
param([string]$ConfigPath = (Join-Path $PSScriptRoot 'config.json'))

$ErrorActionPreference = 'Stop'
$cfg = Get-Content -Raw -Path $ConfigPath | ConvertFrom-Json
$folder = $cfg.backupFolder
New-Item -ItemType Directory -Force -Path $folder | Out-Null
$log = Join-Path $folder 'backup-log.txt'

function Write-Log([string]$msg) {
  $line = '{0}  {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $msg
  Add-Content -Path $log -Value $line
  Write-Host $line
}

function Get-PlainPassword {
  $secure = $cfg.passwordEncrypted | ConvertTo-SecureString
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

$work = $null
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $url = $cfg.supabaseUrl.TrimEnd('/')
  $key = $cfg.publishableKey
  $email = 'abhishek+zivanta.{0}@forbidn.in' -f $cfg.username.Trim().ToLower()

  $body = @{ email = $email; password = (Get-PlainPassword) } | ConvertTo-Json
  $auth = Invoke-RestMethod -Method Post -Uri "$url/auth/v1/token?grant_type=password" `
    -Headers @{ apikey = $key } -ContentType 'application/json' -Body $body
  $headers = @{ apikey = $key; Authorization = "Bearer $($auth.access_token)" }

  $stamp = Get-Date -Format 'yyyy-MM-dd'
  $work = Join-Path $env:TEMP ("zivanta-backup-{0}-{1}" -f $stamp, (Get-Random))
  New-Item -ItemType Directory -Force -Path $work | Out-Null

  # table name -> column used for stable paging
  $tables = [ordered]@{
    patients = 'id'; visits = 'id'; visit_items = 'id'; services = 'id'
    inventory_items = 'id'; stock_movements = 'id'; doctors = 'id'
    departments = 'code'; clinic_settings = 'id'; profiles = 'id'; invites = 'email'
  }
  $counts = @()
  foreach ($t in $tables.Keys) {
    $orderBy = $tables[$t]
    $rows = New-Object System.Collections.ArrayList
    $offset = 0
    $page = 1000
    do {
      $uri = "$url/rest/v1/${t}?select=*&order=${orderBy}.asc&limit=$page&offset=$offset"
      $batch = @(Invoke-RestMethod -Method Get -Uri $uri -Headers $headers)
      foreach ($r in $batch) { [void]$rows.Add($r) }
      $offset += $page
    } while ($batch.Count -eq $page)

    $json = if ($rows.Count -gt 0) { ConvertTo-Json -InputObject @($rows) -Depth 6 } else { '[]' }
    [IO.File]::WriteAllText((Join-Path $work "$t.json"), $json, (New-Object Text.UTF8Encoding $true))
    if ($rows.Count -gt 0) {
      $rows | Export-Csv -Path (Join-Path $work "$t.csv") -NoTypeInformation -Encoding UTF8
    }
    $counts += ('{0}={1}' -f $t, $rows.Count)
  }

  $info = [ordered]@{
    app = 'Zivanta'; created = (Get-Date).ToString('s'); computer = $env:COMPUTERNAME
    source = $url; tables = $counts
  }
  [IO.File]::WriteAllText((Join-Path $work 'backup-info.json'), ($info | ConvertTo-Json), (New-Object Text.UTF8Encoding $true))

  $zip = Join-Path $folder ("Zivanta-backup-{0}.zip" -f $stamp)
  Compress-Archive -Path (Join-Path $work '*') -DestinationPath $zip -Force
  Write-Log ("OK  {0}  ({1})" -f (Split-Path $zip -Leaf), ($counts -join ', '))

  # keep only the newest backups
  $keep = [int]$cfg.keepDays
  if ($keep -gt 0) {
    Get-ChildItem -Path $folder -Filter 'Zivanta-backup-*.zip' |
      Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$keep) } |
      ForEach-Object { Remove-Item $_.FullName -Force; Write-Log ("Removed old backup {0}" -f $_.Name) }
  }
  exit 0
}
catch {
  $msg = $_.Exception.Message
  if ($_.ErrorDetails -and $_.ErrorDetails.Message) { $msg = "$msg $($_.ErrorDetails.Message)" }
  Write-Log ("FAILED  {0}" -f $msg)
  exit 1
}
finally {
  if ($work -and (Test-Path $work)) { Remove-Item -Recurse -Force $work }
}
