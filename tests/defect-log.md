# Defect Log & Phase Verification Record — Grace & Mercy (`app church`)

Each build phase is verified with automated checks and headless Microsoft Edge visual inspection before advancing.

## Phase Summary

| Phase | Scope | Verification Method | Status |
|---|---|---|---|
| **Phase 1** | Offline Studio UI, Idle Dove/Theme Engine, Local JSON/CSV/TXT/SQLite 3 Importers, Bilingual Bible & Song Engine, Service Agenda | `tests/run-all-tests.js` (Node VM executing exact shipped `<script>` blocks) + real Python-generated SQLite 3 DBs | **PASS** |
| **Phase 2** | Mirrored Front TVs (Left & Right HDMI), Back Wall Confidence Projector, Clean Program Feed, Triple-Transport Zero-Drift Sync | Static ID/route audit + 200-step monotonic seq/hash collision test + Edge headless visual captures | **PASS** (after DEF-003 fix) |
| **Phase 3** | Auto-detect USB Camera/Capture Card & Audio Devices, Hot-Plug Rebinding, Audio RMS/Peak Meter, Diagnostics & Pre-Flight Panel | Syntax & DOM integrity checks + Edge headless JS console error scan (0 errors) | **PASS** (hardware tests noted in limitations) |
| **Phase 4** | Program Compositor, Local `.webm` Recording Fallback, RTMP Reconnect Circular Buffer, Electron Windows 11 Wrapper & `package-windows.ps1` | 10× simulated disconnect/reconnect storm test + `desktop/main.js` & `preload.js` syntax checks | **PASS** |
| **Brand Update** | Official **Grace & Mercy Haitian Baptist Church** logo embedded as inline data URI (favicon, top-bar crest, circular gold-bordered idle medallion) + default *Grace & Mercy Burgundy* theme + `Church logo` toggle | `tests/run-all-tests.js` (18/18 passed) + Edge headless visual inspection | **PASS** |

---

## Defects Found & Fixed

### DEF-001 — Built-in Self-Test Assertion Mismatch (Phase 4 QA)
- **Found by:** `tests/run-all-tests.js` (`GM_CORE.runCoreSelfTest()`)
- **Symptom:** Self-test asserted `eng.queuedPackets !== 0` on `StreamFailoverEngine` instance after flush, which was undefined (`snapshot()` exposes `queuedPackets`; instance stores `queue.length`).
- **Fix:** Corrected assertion to check `eng.queue.length === 0 && eng.bufferedBytes === 0 && eng.sentPackets === 2`.
- **Verification:** Re-ran `node tests/run-all-tests.js` → **18/18 passed**.

### DEF-002 — PiP Scene Redundant Background Clear (Phase 3 Code Review)
- **Found by:** Manual review of `SceneRenderer.render()` PiP branch.
- **Symptom:** `ctx.clearRect(px, py, pw, ph)` was called inside the PiP camera branch before clipping, clearing the underlying theme gradient when a camera feed was active.
- **Fix:** Removed the redundant `_drawCover` + `clearRect` sequence and rendered the camera strictly inside the clipped PiP rectangle.

### DEF-003 — Delayed Initial Render When IndexedDB Is Slow / Blocked (Phase 1/2 Visual QA)
- **Found by:** Headless Edge screenshot inspection (`studio.png`).
- **Symptom:** First screenshot captured empty Agenda, Slide Deck, and black Preview/Live canvases because boot waited for `loadLibrary()` (`indexedDB.open()`) before executing initial renders and `requestAnimationFrame(tick)`.
- **Fix:** Rendered Public Domain starter defaults and started the canvas animation loop **synchronously on boot**; added a `1200ms` timeout guard (`Promise.race`) and `onblocked` handler to `GM_DB.open()`; hydrated saved IndexedDB library asynchronously afterward.

### DEF-004 — Output Overlay Badge Overlapping Confidence View Clock (Phase 2 Visual QA)
- **Found by:** Headless Edge screenshot inspection (`confidence.png`).
- **Symptom:** Floating `#output-badge` (`top: 12px; right: 12px`) overlapped the yellow digital clock (`22:24:31`) on the Back Wall Confidence Projector before auto-hiding.
- **Fix:** Moved `#output-badge` to `bottom: 14px; right: 14px` so the clock and stage cue banner stay 100% unobstructed at all times.

---

## Honest Limitations & Edge Cases (Not Faked)

1. **Raw RTMP Push in Browser Mode:** Web browsers strictly prohibit raw TCP/RTMP sockets (`rtmp://`). Opening `app church.html` directly supports local `.webm` recording, OBS Window Capture (`?view=program`), copying a ready-to-run FFmpeg command, and QA failover simulation. For true native YouTube Live RTMP streaming directly from the app, build the standalone Windows 11 app via `package-windows.ps1` (requires Node.js + FFmpeg).
2. **FFmpeg Not Pre-Installed in Build Environment:** FFmpeg was not present on PATH during QA, so `package-windows.ps1` checks for it and prints the exact `winget install Gyan.FFmpeg` command when absent. End-to-end live YouTube RTMP transmission must be tested on the church PC with FFmpeg and a real stream key.
3. **Physical Multi-Monitor HDMI & USB Hot-Plug:** Automated QA verified multi-window routes, zero-drift state hashing, and Edge rendering, but physical USB capture card unplug/replug, XLR mixer gain calibration, and 3-display HDMI extension (`Win + P`) must be confirmed on the church's Windows 11 hardware during a dry run.
4. **Pure-JS SQLite 3 Scope:** Supports standard unencrypted UTF-8 / UTF-16 SQLite 3 table B-trees (including multi-page interior B-trees and overflow chains, verified up to 181 rows + >2.5 KB overflow payload). Encrypted databases (SQLCipher) or uncheckpointed WAL files should be checkpointed or exported to JSON/CSV first.
5. **Browser Storage Cap for Huge Videos:** IndexedDB persists custom backdrop images/loops up to `35 MB` per file offline. Very large sermon videos (>35 MB) play cleanly for the current session without filling browser quota.
