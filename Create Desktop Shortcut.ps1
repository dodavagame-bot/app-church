# Creates a Windows 11 Desktop shortcut with the official Grace & Mercy G†M circular logo icon (.ico)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$ico = Join-Path $root "assets\app-church.ico"
$exe = Join-Path $root "app church.exe"
$cmd = Join-Path $root "Launch App Church.cmd"
$target = if (Test-Path $exe) { $exe } else { $cmd }

$desktop = [Environment]::GetFolderPath("Desktop")
$lnkPath = Join-Path $desktop "App Church — Grace & Mercy.lnk"

$wsh = New-Object -ComObject WScript.Shell
$sc = $wsh.CreateShortcut($lnkPath)
$sc.TargetPath = $target
$sc.WorkingDirectory = $root
$sc.Description = "Grace and Mercy Haitian Baptist Church of Tampa — Bring the Gospel to Your Door."
if (Test-Path $ico) { $sc.IconLocation = "$ico,0" }
$sc.Save()

Write-Host "[OK] Created Desktop Shortcut with official Grace & Mercy icon: $lnkPath" -ForegroundColor Green
