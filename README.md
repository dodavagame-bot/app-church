# App Church — Grace and Mercy Haitian Baptist Church of Tampa

> **"Bring the Gospel to Your Door."** · YouTube: **`@graceandmercy011`**

A sleek, dark obsidian, **offline-first Windows 11 church production & livestream control app** built for **Grace and Mercy Haitian Baptist Church of Tampa**.

---

## Quick Launch (Windows 11)

App Church is a **real standalone Electron desktop app** — it never opens in Microsoft Edge or any web browser.

**Recommended (installer):**
1. Build the installer once (see `desktop\` commands below) or get **`App-Church-Setup-v2.0.0.exe`** from the v2.0.0 GitHub Release.
2. Run the Setup `.exe` — it installs **App Church** with Desktop + Start Menu shortcuts using the official Grace & Mercy icon (`assets/app-church.ico`). Pin it to the taskbar and it keeps the App Church icon.
3. Open **App Church** from the Start Menu or Desktop like any Windows app. Uninstall anytime via **Settings → Apps → Installed apps**.

**From the extracted zip (developer/portable):**
1. Extract **`App-Church-v2.0.0.zip`** into any folder (e.g., `Documents\AppChurch\`).
2. Double-click **`Launch App Church.cmd`** — it starts the Electron app only (the packaged `app church.exe` if present, otherwise the Electron project in `desktop\`). If no Electron runtime exists yet, it prints the exact build commands instead of opening a browser.
3. Run **`Create Desktop Shortcut.ps1`** in PowerShell to place the **official circular Grace & Mercy G†M logo icon (`assets/app-church.ico`)** on your Windows 11 Desktop & Taskbar!

---

## Build Standalone `app church.exe` + `app church.zip`

```powershell
# Requires Node.js LTS (and optional FFmpeg for native multi-platform RTMP push)
winget install Gyan.FFmpeg
powershell -ExecutionPolicy Bypass -File .\package-windows.ps1
```
Output: **`app church.exe`** (inside `dist\`) and **`app church.zip`** (at project root) containing the executable, launcher, icon assets, and folders (`songs/`, `bibles/`, `themes/`, `recordings/`, `config/`).

---

## OAuth Platform Logins (YouTube, Facebook, Twitch, Instagram, TikTok)

- **Manual RTMP text boxes are hidden** under `Advanced (Manual RTMP / Backup)` inside the **Platforms** panel.
- Clicking **Connect** on any platform launches the real system browser (Edge/Chrome) — **App Church never asks for or stores your email or password**.
- To enable full automated OAuth 2.0 PKCE token exchange + **Windows DPAPI encrypted storage (`safeStorage`)** inside `app church.exe`:
  1. Copy `config/oauth-config.example.json` → `config/oauth-config.json` *(gitignored automatically!)*.
  2. Insert your church's real Developer Client IDs (Redirect URI: `http://127.0.0.1:48123/oauth/callback`).
  3. Re-launch App Church and click **Connect**.

> **Honest platform notes:** Instagram Live RTMP requires an eligible Business/Creator account via Live Producer. TikTok LIVE ingest requires an approved Creator/LIVE Studio account & developer access.

---

## Push to GitHub & Enable Auto-Releases (`dodavagame-bot/app-church`)

**First-time setup:**
```powershell
cd "C:\Users\Nemour Ery Dodava\.gemini\antigravity\scratch\app-church"
git init
git config user.name "dodavagame-bot"
git config user.email "dodavagame@gmail.com"
git add .
git commit -m "App Church v1.0.0 — Grace & Mercy Haitian Baptist Church of Tampa"
git branch -M main
git remote add origin https://github.com/dodavagame-bot/app-church.git
git push -u origin main
git tag v1.0.0
git push origin v1.0.0
```

Then enable Pages once on GitHub:
- **Repository → Settings → Pages → Build and deployment → Source: `GitHub Actions`**.
- Live download page: **https://dodavagame-bot.github.io/app-church/**
- Direct latest Windows 11 download: **https://github.com/dodavagame-bot/app-church/releases/latest/download/app-church.zip**

**Publish any future version update (one command, e.g., `v1.0.1`):**
```powershell
git add -A; git commit -m "Release v1.0.1"; git tag v1.0.1; git push origin main --follow-tags
```
*(Or run `.\publish-update.ps1 v1.0.1 "Describe what changed"`.)*

> **Note on archive filename:** GitHub Releases converts spaces in uploaded asset filenames to dots (`app.church.zip`), which breaks direct URLs. Therefore the automated release asset is strictly named **`app-church.zip`** so `releases/latest/download/app-church.zip` always works reliably.

---

## Folder Structure

```text
app-church/
├── app church.html              # Single-file offline desktop UI (obsidian broadcast studio)
├── Launch App Church.cmd        # Electron-only launcher (starts the desktop app; never opens a browser)
├── Create Desktop Shortcut.ps1  # Binds official Grace & Mercy .ico to Windows Desktop
├── package-windows.ps1          # One-command Electron app church.exe + app church.zip builder
├── assets/
│   ├── app-church.ico           # Multi-size Windows 11 icon (16..256 px)
│   ├── icon-512.png / icon-256.png / logo-circle.png
│   └── grace-mercy-logo.png     # Original uploaded logo
├── desktop/                     # Electron native wrapper (frameless titlebar, OAuth DPAPI, FFmpeg)
│   ├── main.js
│   ├── oauth-manager.js
│   ├── preload.js
│   └── package.json
├── config/oauth-config.example.json
├── songs/                       # Drop Haitian songbooks here (JSON/CSV/TXT/SQLite)
├── bibles/                      # Drop French/English/Kreyòl Bible files here
├── themes/                      # Swappable Sunday/Event theme packs
├── recordings/                  # Portable recordings folder (default: Downloads/AppChurch/)
├── docs/index.html              # GitHub Pages one-click download site
├── .github/workflows/           # Auto-deploy GitHub Pages + Windows .exe Release CI
├── samples/                     # Public Domain (KJV 1769, LSG 1910) & CC0 starter packs
└── tests/                       # Automated Node QA suite + defect log
```

---

## Licensing

Code is MIT licensed (`LICENSE`). No copyrighted Bible translations or copyrighted Haitian songbooks are hardcoded; only public-domain samples (KJV 1769, Louis Segond 1910, *Amazing Grace* 1779) and an original CC0 welcome slide are bundled.
