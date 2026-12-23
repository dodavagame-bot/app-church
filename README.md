# App Church — Grace and Mercy Haitian Baptist Church of Tampa

> **"Bring the Gospel to Your Door."** · YouTube: **`@graceandmercy011`**

A sleek, dark obsidian, **offline-first Windows 11 church production & livestream control app** built for **Grace and Mercy Haitian Baptist Church of Tampa**.

---

## Quick Launch (Windows 11)

1. Extract **`app church.zip`** into any folder (e.g., `Documents\AppChurch\`).
2. Double-click **`Launch App Church.cmd`** (or **`app church.exe`** once built via `package-windows.ps1` or GitHub Releases).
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

## Push to GitHub & Enable One-Click Download Page (GitHub Pages)

```powershell
cd "C:\Users\Nemour Ery Dodava\.gemini\antigravity\scratch\app-church"
git init
git add .
git commit -m "App Church v2.0 — Grace & Mercy Haitian Baptist Church of Tampa"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/app-church.git
git push -u origin main
```

1. On GitHub → **Settings → Pages → Build and deployment → Source: `GitHub Actions`**.
   The included workflow (`.github/workflows/pages.yml`) automatically publishes your sleek download page from `docs/`.
2. To auto-build the real Windows 11 **`app church.exe`** + **`app church.zip`** in the cloud and attach it to a GitHub Release:
   ```powershell
   git tag v2.0.0
   git push origin v2.0.0
   ```
   The workflow (`.github/workflows/build-windows.yml`) compiles `app church.exe` on Windows Runners, bundles `app church.zip`, and publishes it for one-click download!
3. Update the two GitHub URLs inside `docs/index.html` with your actual GitHub username/repo name.

---

## Folder Structure

```text
app-church/
├── app church.html              # Single-file offline desktop UI (obsidian broadcast studio)
├── Launch App Church.cmd        # Native frameless Edge/Chrome App-Mode launcher (or .exe)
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
