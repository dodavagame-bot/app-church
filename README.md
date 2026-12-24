# App Church Dodava

[![Download for Windows](https://img.shields.io/badge/Download%20for%20Windows-Installer%20(.exe)-8b1e32?style=for-the-badge&logo=windows)](https://github.com/dodavagame-bot/app-church/releases/latest/download/App-Church-Setup.exe)

## ⬇️ [Download Latest Windows Installer](https://github.com/dodavagame-bot/app-church/releases/latest/download/App-Church-Setup.exe)

That link **always downloads the newest version** of the App Church Windows installer (`App-Church-Setup.exe`) — no GitHub browsing needed.

- Prefer the exact v2.0.2 file? Direct link: [App-Church-Setup-v2.0.2.exe](https://github.com/dodavagame-bot/app-church/releases/download/v2.0.2/App-Church-Setup-v2.0.2.exe)
- Download page: **https://dodavagame-bot.github.io/app-church/**

---

**App Church Dodava — Free church presentation software for Windows 11.**

App Church is a free, offline-first Windows 11 app for running church services: a bilingual French/English Bible (Louis Segond 1910 + KJV) with click-to-display verses, a built-in library of 1,375 hymns with full lyric-phrase search, mirrored live outputs for front TVs, and multi-platform streaming controls. It was built for **Grace and Mercy Haitian Baptist Church of Tampa** — and any church is welcome to use it.

> **"Bring the Gospel to Your Door."** · YouTube: **`@graceandmercy011`**

---

## Install (Windows 11)

1. Click **Download Latest Windows Installer** above — the `.exe` downloads immediately.
2. Run **`App-Church-Setup.exe`**. If Windows SmartScreen appears, click **More info → Run anyway** (the installer is not yet code-signed).
3. App Church installs with **Desktop + Start Menu shortcuts** using the official Grace & Mercy icon, and registers in **Settings → Apps → Installed apps** so you can uninstall it anytime.
4. Open **App Church** from the Start Menu or Desktop like any Windows app. Pin it to the taskbar and it keeps the App Church icon — it is a real standalone Electron desktop app, never a browser or Microsoft Edge window.
5. **Updates are built in:** use the **Check for Updates** button in the app's bottom bar — newer versions download in the background and install in one click.

---

## Features

- **Bilingual Bible** — full French LSG 1910 + English KJV side by side (31,216 verses bundled, works fully offline). Click a verse to send it to the Live Preview and mirrored front TVs. **Prev / Next** transport buttons step chapter by chapter (Psalm 23 → 24 → 25…).
- **1,375-song hymnal built in** — the complete cesperance.com library (Chant d'Espérance, Mélodies Joyeuses, Réveillons-Nous and more) with full lyrics and accent-insensitive lyric-phrase search. Add and edit your own songs too.
- **Live outputs** — two true 16:9 tiles (Camera Feed + Live Preview) with mirrored HDMI front TVs and a confidence view.
- **Multistream** — connect YouTube, Facebook, Twitch and more from the Platforms panel and GO LIVE to all connected platforms (uses your church's own platform accounts/Client IDs).
- **Themes** — including the pure-black **Grace & Mercy** theme with the water-blue dove, plus import your own custom background images.
- **Offline-first** — Bible, songs, themes and recordings all work with no internet. No account, no login, no subscription — free.

---

## Quick Launch (from the source zip, developer/portable)

The installer above is the recommended way to run App Church. From the extracted **`App-Church-v2.0.2.zip`** instead:

1. Extract the zip into any folder (e.g., `Documents\AppChurch\`).
2. Double-click **`Launch App Church.cmd`** — it starts the Electron app only (the packaged `app church.exe` if present, otherwise the Electron project in `desktop\`). If no Electron runtime exists yet, it prints the exact build commands instead of opening a browser.
3. Optionally run **`Create Desktop Shortcut.ps1`** in PowerShell to place the **official circular Grace & Mercy logo icon (`assets/app-church.ico`)** on your Desktop.

---

## Build the Installer Yourself

Requires Node.js LTS on Windows:

```powershell
cd desktop
npm install
npm run dist:win
```

Output: **`desktop\dist\App-Church-Setup-v2.0.2.exe`** (NSIS installer), plus `latest.yml` and the `.exe.blockmap` used by the in-app auto-updater. Optional: `winget install Gyan.FFmpeg` for native multi-platform RTMP push.

Every push to `main` that touches `desktop/**` also triggers the **Build Windows Installer** GitHub Actions workflow (`.github/workflows/build-windows.yml`), which builds on `windows-latest` and attaches the versioned installer, a stable **`App-Church-Setup.exe`** alias, `latest.yml`, and the blockmap to the GitHub release — so the download links at the top of this README always serve the newest build.

---

## OAuth Platform Logins (YouTube, Facebook, Twitch, Instagram, TikTok)

- **Manual RTMP text boxes are hidden** under `Advanced (Manual RTMP / Backup)` inside the **Platforms** panel.
- Clicking **Connect** on any platform launches the real system browser (Edge/Chrome) — **App Church never asks for or stores your email or password**.
- To enable full automated OAuth 2.0 PKCE token exchange + **Windows DPAPI encrypted storage (`safeStorage`)** inside the app:
  1. Copy `config/oauth-config.example.json` → `config/oauth-config.json` *(gitignored automatically!)*.
  2. Insert your church's real Developer Client IDs (Redirect URI: `http://127.0.0.1:48123/oauth/callback`).
  3. Re-launch App Church and click **Connect**.

> **Honest platform notes:** Instagram Live RTMP requires an eligible Business/Creator account via Live Producer. TikTok LIVE ingest requires an approved Creator/LIVE Studio account & developer access.

---

## Folder Structure

```text
app-church/
├── app church.html              # Single-file offline desktop UI (obsidian broadcast studio)
├── Launch App Church.cmd        # Electron-only launcher (starts the desktop app; never opens a browser)
├── Create Desktop Shortcut.ps1  # Binds official Grace & Mercy .ico to Windows Desktop
├── package-windows.ps1          # One-command Electron app builder script
├── assets/
│   ├── app-church.ico           # Multi-size Windows 11 icon (16..256 px)
│   ├── icon-512.png / icon-256.png / logo-circle.png
│   ├── grace-mercy-logo.png     # Original uploaded logo
│   └── grace-mercy-dove.svg     # Water-blue dove emblem (Grace & Mercy theme)
├── desktop/                     # Electron native wrapper (frameless titlebar, OAuth DPAPI, FFmpeg, auto-updater)
│   ├── main.js
│   ├── oauth-manager.js
│   ├── preload.js
│   └── package.json
├── config/oauth-config.example.json
├── songs/                       # Bundled 1,375-song library + your own songbooks (JSON/CSV/TXT/SQLite)
├── bibles/                      # Bundled bilingual LSG 1910 + KJV Bible data
├── themes/                      # Swappable Sunday/Event theme packs
├── recordings/                  # Portable recordings folder (default: Downloads/AppChurch/)
├── docs/                        # GitHub Pages download site (index.html, robots.txt, sitemap.xml)
├── .github/workflows/           # Windows installer CI (build-windows.yml) + GitHub Pages deploy
├── samples/                     # Public Domain (KJV, LSG 1910) & CC0 starter packs
└── tests/                       # Automated Node QA suite + defect log
```

---

## Licensing

Code is MIT licensed (`LICENSE`). No copyrighted Bible translations or copyrighted Haitian songbooks are hardcoded; the bundled Bible is public domain (KJV, Louis Segond 1910) and the bundled hymn library is the public cesperance.com collection.
