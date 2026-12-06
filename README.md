# Blip — Privacy-First Desktop Companion for Windows 11

> **Blip. Your tiny workday buddy.**

Blip is a lightweight desktop companion built with **Electron, TypeScript, and React (Vite)**. A tiny pixel pet lives on your screen, follows your workday from local activity signals, keeps you on today's goal with gentle nudges — never a lecture — and writes an evidence-backed nightly reflection: what moved forward, what pulled your attention, and one small experiment for tomorrow.

![Blip demo — the pixel pet's states and the daily timeline](docs/blip-readme.gif)

*Mochi cycling through her states while the day's timeline assembles.*

---

## What Blip Does

- **A living pixel pet.** 10 companions, 8 states each (`idle`, `focused`, `distracted`, `alert`, `celebrate`, `sleepy`, `sleeping`, `thinking`), mood (0–100), XP, and 3 growth levels — all reacting to your real activity.
- **Morning goals.** Set 1–3 goals with category chips and optional apps. Blip matches your activity against them and nudges you when you drift (default: after 10 minutes off-goal, at most 6 nudges a day, never during meetings or fullscreen).
- **Focus sprints.** 25/50-minute sessions from the tray, the pet menu, or the dashboard.
- **A real timeline.** Dashboard with today's Focus Score, active time, context switches, category breakdown, hourly cadence, and a live activity stream.
- **Nightly reflection.** At 22:00 (configurable), Blip compiles your day into headline, daily wins, attention traps, and one experiment for tomorrow — with a warm note from your pet. Weekly review compares this week against last week, computed locally.
- **Works fully offline.** Without an API key, everything runs on local rules, a classification cache, and code-generated templates.

## Privacy Guarantees

- **Zero screenshots on disk.** In-memory window captures (downscaled to ≤960 px foreground / ≤900 px fallback) are processed using native Windows WinRT OCR (`Windows.Media.Ocr` primary) or offline bundled `tesseract.js` (`eng.traineddata.gz`) fallback, then dereferenced immediately. No screenshot file is ever written to disk or transmitted over the network. OCR text snippets are capped at 1,500 chars locally and auto-cleared after 7 days (with 3-minute idle OCR worker teardown).
- **Local privacy redactor** (`src/main/privacy/redactor.ts`). Before any text leaves the machine, Blip masks emails (`[EMAIL]`), phone numbers (`[PHONE]`), URLs with query strings (`[URL_REDACTED]`), 6+ digit numbers (`[NUMBER]`), and API keys/tokens (`[KEY_REDACTED]` / `[TOKEN_REDACTED]`).
- **Titles-Only Mode.** Skip screenshots and OCR entirely — app name and window title only.
- **Blocklist shield.** Password managers, banking terms, and private/incognito windows are skipped completely: no screenshot, no OCR, no database entry. (Editable, defaults shipped.)
- **Encrypted key storage.** API keys are encrypted with Electron `safeStorage` (Windows DPAPI) — never plain text, never logged.
- **Payload inspection & data wipe.** See the exact redacted JSON last sent to the LLM in Settings, or remove everything with **Delete all my data**.
- **Pause anytime.** Global hotkey (`Ctrl+Alt+P`), tray menu, or dashboard — capture also auto-pauses on lock/suspend.

## What Is Sent When AI Is Enabled

Images are **never** sent. With an API key configured, only redacted text leaves the device:

- **Batch classification** (every 5 minutes, only windows local rules couldn't classify): app name, redacted window title, and up to 300 characters of redacted OCR text (omitted entirely in Titles-Only Mode).
- **Nightly summary** (22:00 default, with catch-up on launch): daily aggregates only — active hours, category durations, top 5 apps, longest focus streak, context-switch count, goal completion, best/worst hour, and up to 10 redacted activity labels. Raw OCR is never sent.

No API key? Nothing is sent at all.

## AI Providers

Groq by default, Gemini optional, offline always:

| Role | Default model |
|---|---|
| Classification | `llama-3.1-8b-instant` |
| Nightly summary | `llama-3.3-70b-versatile` |

Model availability is verified at startup with automatic fallback to any available Llama model. Requests use exponential backoff, honor `Retry-After` on 429/5xx, and fall back through the provider order (Groq → Gemini → offline rules) configured in **Settings → AI Provider & Credentials**. Daily request limits and usage stats are tracked locally.

**Setup:** create a free key at [console.groq.com/keys](https://console.groq.com/keys) and paste it during onboarding, or later under Settings, then click **Test key**.

## Controls

- **Right-click the pet:** Hop Along Taskbar, Snap to Taskbar Line, Reset Position (`Ctrl+Alt+R`), Pause/Resume, 25m/50m Focus Sprint, Open Dashboard, Settings, Quit
- **Double-click the pet:** Hop safely across taskbar anchor spots (clamped strictly inside the Windows display work area across 100%–150%+ DPI scaling) · **Double-click the tray icon:** open the Dashboard
- **Drag the pet:** Move anywhere inside your screen work area; releases near the bottom snap cleanly onto the taskbar and persist position
- **Tap the pet:** mood +1 · **Triple-tap:** celebrate · **Global hotkeys:** `Ctrl+Alt+P` (pause/resume) and `Ctrl+Alt+R` (bring pet back to taskbar)

## Architecture (`src/`)

- `main/` — Electron main process, DPI-safe overlay bounds & `Ctrl+Alt+R` rescue (`overlayBounds.ts`), tray, global hotkeys, rotating logger, LLM layer (`GroqProvider`, `GeminiProvider`, `NullProvider`, `LLMManager`), privacy components
- `capture/` — active-window Win32 loop (`activeWin.ts`), idle/lock detection, in-memory `desktopCapturer`, Windows WinRT (`Windows.Media.Ocr`) primary + offline `tesseract.js` OCR fallback (`ocrWorker.ts`)
- `classify/` — editable `rules.json`, SQLite classification cache, 5-minute LLM batching, single-pass SQLite hourly focus scoring
- `goals/` — daily goals (with category chips and optional app-keyword filters), focus sprints, drift detection
- `pet/` — 8-state machine, mood/XP/levels, nudge templates
- `summary/` — daily aggregates, strict-JSON LLM summaries with offline fallback, weekly review
- `db/` — native `better-sqlite3` (WAL + composite indexes + 64-stmt LRU cache) with automatic `sql.js` WASM fallback, schema migrations, 7-day snippet auto-expiry, encrypted settings
- `renderer/` — code-split React UI (`PetOverlay` eager + `React.lazy` for `DashboardApp`, `Onboarding`, `SettingsView`)
- `assets/pets/` — 256×256 pixel sprites for ten companions: Mochi the Cat, Minty the Dragon, Yuzu the Capybara, Pip the Axolotl, Boba, Blinky the Angel Eye, Bandit the Raccoon, Cosmo the Space Bear, Spore the Glowshroom, Sir Pickle the Knight
- `assets/brand/` — official Blip logo, tray icon, and installer marks

## Development, Testing & Packaging

```bash
npm install          # dependencies
npm run build        # renderer (Vite) + Electron main (TypeScript)
npm test             # classifier, redactor, Groq fallback chain, drift, pet state, summary
npm start            # run Blip locally
npm run rebuild      # compile better-sqlite3 for the local Electron (dist runs this automatically)
npm run rebuild:node # switch better-sqlite3 back to the plain-Node prebuild (for `npm test`)
npm run dist         # Windows NSIS installer -> release/Blip Setup <version>.exe
```

The DB layer prefers native `better-sqlite3` in WAL mode and falls back to `sql.js` WASM automatically when ABI-mismatched or blocked by Windows Application Control (verified via `abi.txt` before loading — see `src/db/database.ts`). OCR uses inbox Windows WinRT (`Windows.Media.Ocr`) first with bundled offline `eng.traineddata.gz` (`tesseract.js`) fallback so it works offline from the first run.

## Performance & Resource Benchmarks

Measured on Windows 11 (Dell Inspiron 14 5430 · Intel Core i5-1335U · 16 GB RAM · Intel Iris Xe, no discrete GPU):

| Metric | Measured Result | Target / Budget |
|---|---|---|
| Idle average CPU (all Blip processes) | **2.27%** | `< 3%` (`5%` hard limit) |
| Steady RAM (idle / busy / offline / fullscreen) | **302.8–332.6 MB** (`391.5 MB` w/ Dashboard open) | `< 400 MB` |
| Capture tick latency (`p95`) | **4–6 ms** | `< 50 ms` |
| Dashboard first data load (`30d` seeded) | **296 ms** (`56 ms` p95 long-task) | `< 1,000 ms` |
| Native `better-sqlite3` WAL (20k segments) | **113 ms** inserts (`19×` faster vs `sql.js` ~2.1s), **18 ms** full-day scan (`6×` faster), **0.8 ms** timeline query (`7×` faster) | No 45s full-DB export pause |
| Offline bundled `tesseract.js` fallback (`eng.traineddata.gz`) | **469 ms** cold / **71 ms** warm (0 network) | Zero-WASM WinRT primary |

## Acceptance Criteria

- [x] Runs within a 5% average CPU (measured 2.27% idle avg) and 400 MB RAM budget.
- [x] No screenshot file ever exists on disk — captured in memory for OCR, then discarded.
- [x] Operates fully offline without an API key (`NullProvider`: local rules + code-generated templates).
- [x] Pet transitions cleanly across all 8 states and stays clamped inside screen work area bounds (`Ctrl+Alt+R` reset).
- [x] Nightly summary generates on schedule and catches up after sleep/off time.
- [x] Pause hotkey/menu, blocklist filtering, privacy redactor, payload inspection, and data wipe all work end to end.

## License & Code Signing Policy

Blip is open-source software licensed under the [MIT License](LICENSE).

Free code signing provided by [SignPath.io](https://signpath.io), using a certificate by [SignPath Foundation](https://signpath.org). Release binaries are built exclusively on GitHub-hosted runners (`windows-2022`) from this public repository, and will not transfer any unauthorized or proprietary code.

