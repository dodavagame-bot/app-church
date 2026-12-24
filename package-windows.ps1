# Single-Command Windows 11 Packager for App Church
# Builds standalone Electron `app church.exe` (with official Grace & Mercy .ico)
# and packages everything cleanly into `app church.zip`.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$desktop = Join-Path $root "desktop"

Write-Host "=== App Church — Grace & Mercy Haitian Baptist Church of Tampa ===" -ForegroundColor Yellow

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Error "Node.js LTS is required. Install from https://nodejs.org/ and re-run."
}
Write-Host "[OK] Node.js: $(node -v)" -ForegroundColor Green

if (Get-Command ffmpeg -ErrorAction SilentlyContinue) {
    Write-Host "[OK] FFmpeg found: $((Get-Command ffmpeg).Source)" -ForegroundColor Green
} else {
    Write-Warning "FFmpeg not found. Local .webm recording & offline features work. Install FFmpeg for native multi-platform RTMP push: winget install Gyan.FFmpeg"
}

Push-Location $desktop
try {
    npm install
    if ($LASTEXITCODE -ne 0) { throw "npm install failed." }
    npm run dist:win
    if ($LASTEXITCODE -ne 0) { throw "electron-builder failed." }
} finally {
    Pop-Location
}

# Stage clean app church.zip bundle
$stage = Join-Path $env:TEMP "app-church-bundle"
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Force -Path $stage | Out-Null

foreach ($item in @("app church.html","Launch App Church.cmd","Create Desktop Shortcut.ps1","assets","songs","bibles","themes","recordings","config","README.md","LICENSE")) {
    $src = Join-Path $root $item
    if (Test-Path $src) { Copy-Item -Recurse -Force $src (Join-Path $stage $item) }
}
$builtExe = Get-ChildItem -Path (Join-Path $desktop "dist") -Filter "*.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
if ($builtExe) {
    Copy-Item -Force $builtExe.FullName (Join-Path $stage "app church.exe")
}

# Copy to hyphenated app-church.zip (matches GitHub Releases direct download URL cleanly!)
$zipPath = Join-Path $root "app-church.zip"
if (Test-Path $zipPath) { Remove-Item -Force $zipPath }
Compress-Archive -Path "$stage\*" -DestinationPath $zipPath -CompressionLevel Optimal
Remove-Item -Recurse -Force $stage

Write-Host "`n[COMPLETE] Packaged: $zipPath" -ForegroundColor Green
