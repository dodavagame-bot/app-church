# Single-command updater to commit, tag, and trigger automated Windows 11 GitHub Release + Pages deploy
# Usage: .\publish-update.ps1 v1.0.1 "Fix camera reconnect message"
param(
    [Parameter(Mandatory=$true)][string]$Version,
    [string]$Message = "Release update"
)
$ErrorActionPreference = "Stop"
if ($Version -notmatch "^v\d+\.\d+\.\d+") {
    Write-Error "Version must start with 'v' (example: v1.0.1)"
}
git add -A
git commit -m "$Version - $Message"
git tag -a $Version -m "App Church $Version"
git push origin main --follow-tags
Write-Host "`n[OK] Pushed $Version! GitHub Actions is building app-church.zip and updating https://dodavagame-bot.github.io/app-church/" -ForegroundColor Green
