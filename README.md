# MeetBlip (Blip Desktop) — Privacy-First AI Focus Companion for Windows 11

> **Blip. Your tiny workday buddy.** · Canonical site: [meetblip.vercel.app](https://meetblip.vercel.app/)

**MeetBlip (Blip Desktop)** is a free, MIT-licensed, offline-capable AI focus companion for 64-bit Windows 11 built with **Electron, TypeScript, React (Vite), and SQLite**. An animated pixel companion stays anchored flush on your taskbar, observes foreground window activity locally in RAM, gently nudges when work drifts off your daily goals, and compiles evidence-backed nightly reflections without saving screenshots to disk.

![MeetBlip (Blip Desktop) demo — pixel pet states and daily focus timeline](docs/blip-readme.gif)

*Mochi cycling through her behavioral states while the local daily timeline assembles.*

> **Disambiguation:** MeetBlip (Blip Desktop) is developed by Prit Patel at [github.com/pritpatel2412/Blip](https://github.com/pritpatel2412/Blip). It is unrelated to the Blip file-transfer app (`blip.net`), Blip conversational AI (`blip.ai`), Blip AI dictation (`blipai.app`), Salesforce's BLIP vision-language model, or BrightHR shift software.

---

## Core Capabilities

- **Living Taskbar Companion:** Ten original pixel-art characters (`256×256` transparent PNGs across 8 behavioral states: `idle`, `focused`, `thinking`, `celebrate`, `distracted`, `alert`, `sleepy`, `sleeping`) with mood (`0–100`), XP, and 3 progression levels, clamped safely within Windows display `workArea` bounds across `100%–150%+` DPI scaling.
- **Morning Goals & Gentle Drift Nudges:** Pin `1–3` daily goals tagged by category (`coding`, `writing`, `learning`, `communication`, `admin`) and optional app keywords. Continuous off-goal activity triggers instant local template nudges (default `10m` threshold, capped at `6/day`) that automatically stay silent during video calls (via local Windows mic/webcam ConsentStore awareness) and fullscreen apps.
- **Built-in Focus Sprints:** Launch `25m` or `50m` timed focus sprints from the taskbar companion menu, system tray, or Dashboard.
- **Portable Build, Redacted Diagnostics & Keyboard-First UX (`v1.0.9`):** Ships both the NSIS installer (`Blip-Setup-1.0.9.exe`) and standalone portable executable (`Blip-Portable-1.0.9.exe`), live Windows taskbar & header progress bars for update downloads and active focus sprints, `Ctrl+1–6` / `Ctrl+,` / `?` keyboard shortcuts, themed confirmation modals & status toasts, tooltips, crash logging hooks, and on-device redacted bug-report diagnostics ([docs/USER_MANUAL.md](docs/USER_MANUAL.md)).
- **Real-Time Local Timeline & Day Replay (`v1.0.8`):** View today's Focus Score (scaled smoothly by active hours with `<10s` alt-tab bounce filtering and neutral meeting handling), active duration, context switches, category breakdown, hourly focus cadence, and classified activity stream inside the local Dashboard — plus a scrubbable **Replay** tab to play back your day and fix any segment (`On-goal`, `Drift`, `Meeting`) in one click.
- **Generative OpenUI Nightly Recap & Weekly Reviews (`v1.0.8`):** At `22:00` local time (with automatic catch-up on launch), Blip renders an adaptive OpenUI daily recap ([docs/OPENUI.md](docs/OPENUI.md)) bound strictly to SQLite aggregates — using offline code templates by default or optional Groq SSE streaming with strict AST/numbers validation, an **Under the hood** DSL inspector + local replay drawer, one-click `@SetFirstStep` tomorrow planning, and an allowlisted **Share PNG** recap card.
- **Year in Blips Heatmap:** Browse a local 53-week dark pet-themed activity calendar of daily focus minutes and completed goals, inspect hourly breakouts and streaks, and export an allowlisted PNG summary card with zero cloud uploads.
- **Blip Learns You, OCR Denylist & Battery Saver:** Correct any nudge bubble or timeline/replay row with optional today-only recalculation and Undo, manage up to `300` local rules under **Settings → My corrections**, skip capture/OCR on sensitive messaging/mail/finance apps, toggle Call Awareness or Demo Mode (`BLIP_DEMO=1`), and slow capture/OCR polling automatically on battery (`powerMonitor`).
- **Offline-First Operation & Auto-Updates:** Core window polling, expanded local dev/AI classification rules (`rules.json`), focus sprints, drift nudges, Call Awareness, and template-based OpenUI/nightly/weekly summaries run `100%` offline with no account or API key required — and zero external runtime downloads needed after installing. Optional automatic in-app updates via GitHub Releases (`electron-updater`, `.blockmap` deltas) keep Blip current cleanly and can be toggled anytime in Onboarding or Settings.

---

## Privacy, Screenshot Handling & Redaction Boundaries

### Screenshot & OCR Handling (RAM-Only)

- **Zero Disk Screenshots:** Blip never writes screenshot files (`PNG`, `JPEG`, etc.) to disk and never transmits images over the network.
- **Primary Native OCR (`Windows.Media.Ocr`):** On Windows 11, Blip captures the active foreground window rectangle in volatile memory (`DWMWA_EXTENDED_FRAME_BOUNDS` cropped and clamped to the virtual multi-monitor desktop, skipping minimized windows and falling back to full-screen only on rect errors, downscaled to `<=960 px` wide) and runs inbox Windows WinRT OCR off-tick so the main capture loop never blocks (`src/capture/activeWin.ts`, `src/capture/windowRect.ts`). Deterministic non-browser desktop apps matched by local/user rules skip OCR automatically to save CPU, while browser windows always retain OCR so post-OCR privacy/incognito scrubbing still runs.
- **Offline Fallback OCR (`tesseract.js`):** When WinRT OCR is unavailable, Blip falls back to Electron `desktopCapturer` (`<=900 px` in-memory JPEG buffer) processed by an offline bundled `tesseract.js` worker (`assets/tessdata/eng.traineddata.gz`, `30s` default cooldown on AC / `60s` on battery). The image buffer reference is cleared immediately in `finally`, and the fallback Tesseract WASM worker unloads automatically after **3 minutes** of inactivity to keep RAM bounded.
- **Local Data Retention:** Extracted OCR snippets are truncated to **1,500 characters**, stored locally in `%APPDATA%\blip\blip.db`, and automatically cleared after **7 days** (checked on startup and every 12 hours). No keystrokes or typing cadence are ever logged.

### Privacy Controls & Blocklist Shield

- **Automatic Exclusions:** Capture, OCR, and database logging are skipped completely whenever Private/Incognito/InPrivate browsers (detected both by window titles and via cached Windows UI Automation frame inspection even when site titles omit `"Incognito"`), Blip's own windows (checked by PID, app name, and title), default password managers (`1password`, `bitwarden`, `keepass`, `lastpass`, `dashlane`), banking keywords (`bank`, `banking`, `chase`, `wells fargo`, `hdfc`, `icici`, `sbi`), Windows lock/UAC prompts (`LockApp`, `LogonUI`, `ConsentUI`), or pause mode are active. Custom blocklist keywords accept comma, newline, or semicolon separators in Settings and also scrub matching segments post-OCR (`v1.0.2`).
- **Titles-Only Mode:** Disable screen capture and OCR completely in Settings so only local app names and window titles are inspected.
- **Encrypted Key Storage:** Optional API keys are encrypted locally using Electron `safeStorage` (backed by Windows DPAPI) — never stored in plain text or logged. Blip refuses to store API keys in plaintext if `safeStorage` is unavailable inside Electron.
- **Payload Inspection & Data Wipe:** Inspect the exact JSON payload last transmitted to an LLM under **Settings > Last Payload Inspection**, or wipe all local segments, goals, summaries, cache entries, usage counters, and stored API keys via **Delete all my data**.

### Local Redaction & Known Limitations

Before any optional message reaches an external AI provider, `redactText()` (`src/main/privacy/redactor.ts`) runs deterministically on-device to replace structured sensitive tokens:

- API key prefixes (`gsk_`, `sk-`, `AIza`, `ghp_`, `gho_`, `ghu_`, `xox*-`) → `[KEY_REDACTED]`
- JWTs, `>=32`-character hex hashes, and `>=30`-character mixed alphanumeric tokens → `[TOKEN_REDACTED]`
- HTTP/HTTPS URLs containing query parameters (`?`) → `[URL_REDACTED]`
- Email addresses → `[EMAIL]`
- Formatted or `+`-prefixed phone numbers → `[PHONE]`
- Unbroken sequences of `6+` digits (OTPs, account fragments, card numbers) → `[NUMBER]`

**Redaction limitations to keep in mind:** Regex-based redaction is pattern-bound and cannot recognize unstructured confidential prose (for example, private names without email addresses, internal project codenames, non-prefixed secrets shorter than 30 characters, or numeric IDs under 6 digits). For strict confidentiality workflows, add sensitive app/title keywords to your Blocklist, enable **Titles-Only Mode**, or leave AI keys unset for zero outbound traffic.

---

## Data Sent When Optional Cloud AI Is Enabled

Without an API key, zero bytes leave your machine for AI features. When an API key is configured:

- **Images:** Never transmitted.
- **Unknown-Window Batch Classification** (every `5 minutes`, capped at `30` windows per call, solely for windows not matched by local `rules.json`, user rules, or SQLite cache): app executable name, redacted window title, and up to **300 characters** of redacted OCR text (omitted entirely in **Titles-Only Mode**).
- **Nightly Summary & OpenUI Generation** (`22:00` local time or next-launch catch-up): compiled daily aggregates only — total active hours, category durations, top 5 app names, longest focus streak, context-switch count, goal completion percentage, meeting time/count, best/worst hour, up to **10 short redacted activity labels**, and sanitized goal titles inside `<untrusted_goals>`. Raw OCR text and external links are never included.

---

## AI Provider Chain & Offline Fallback

| Role | Default Groq Model | Optional Fallback Provider | Offline Guaranteed Fallback |
|---|---|---|---|
| Batch Classification | `llama-3.1-8b-instant` | `gemini-2.0-flash` | Deterministic `rules.json` + local SQLite cache |
| Nightly Reflection | `llama-3.3-70b-versatile` | `gemini-2.0-flash` | `NullProvider` code-generated summary templates |

- **Model & Quota Handling:** At startup, `LLMManager` verifies available Groq models via `GET /models`, filtering out non-chat models (Whisper/TTS/Guard) and falling back automatically to available Llama models. Transient HTTP `429`/`5xx` errors trigger exponential backoff honoring `Retry-After` headers.
- **Provider Order:** Configured in **Settings → AI Provider & Credentials** (default order: `groq` → `gemini` → `null`). If a provider fails, has no key, or hits the local daily request limit (`1,000` requests/day default), Blip falls through seamlessly to the next configured provider or offline `NullProvider`.
- **Groq Setup:** Create a free key at [console.groq.com/keys](https://console.groq.com/keys), paste it during Onboarding or in Settings, and click **Test key**.

---

## Windows Compatibility & Controls

- **Supported OS:** Windows 11 (64-bit / `x64`). The Electron app uses Win32 active-window inspection (`src/capture/activeWin.ts`), Windows DPAPI key storage (`safeStorage`), and inbox Windows WinRT OCR (`Windows.Media.Ocr`).
- **Installer Signing Advisory:** Community NSIS installers (`Blip-Setup-<version>.exe`) are unsigned pending SignPath Foundation code signing and may trigger a Windows SmartScreen prompt. Choose **More info → Run anyway** or build and launch directly from this MIT repository.

### Taskbar & Hotkey Controls

- **Double-click the pet:** Hop safely across taskbar anchor spots (clamped strictly inside display `workArea` bounds at `100%–150%+` DPI scaling).
- **Double-click the tray icon:** Open the Dashboard.
- **Drag the pet:** Move anywhere inside screen bounds; releasing near the bottom edge snaps to the taskbar and persists coordinates.
- **Tap / Triple-tap:** Tap for `+1` mood; triple-tap to trigger celebrate.
- **Right-click menu:** Hop Along Taskbar, Snap to Taskbar Line, Reset Position (`Ctrl+Alt+R`), Pause/Resume, `25m` / `50m` Focus Sprint, Open Dashboard, Settings, Quit.
- **Global Hotkeys:** `Ctrl+Alt+P` toggles capture pause/resume; `Ctrl+Alt+R` returns the pet immediately to its default taskbar spot.

---

## Architecture Overview (`src/`)

- `src/main/` — Electron main process, DPI-safe overlay bounds & `Ctrl+Alt+R` rescue (`overlayBounds.ts`), tray & hotkeys, rotating logger, LLM providers (`groq.ts`, `gemini.ts`, `null.ts`, `llmManager`), and privacy (`redactor.ts`, `payloadTracker.ts`).
- `src/capture/` — 5-second Win32 foreground polling (`activeWin.ts`), idle/lock/suspend pause, in-memory `desktopCapturer`, Windows WinRT primary OCR & offline `tesseract.js` worker (`ocrWorker.ts`).
- `src/classify/` — Editable `rules.json`, normalized SQLite cache, 5-minute batching, and single-pass SQLite hourly scoring.
- `src/goals/` — Daily goals (1–3 with category chips and optional app filters), focus sprints, and bounded drift detection.
- `src/pet/` — 8-state machine, mood/XP/levels, and gentle nudge templates.
- `src/summary/` — Daily aggregators, strict-validated OpenUI Lang streaming & fallback (`src/shared/openui/*`), classic `NullProvider` code templates, wake/launch catch-up, and weekly reviews.
- `src/db/` — Native `better-sqlite3` WAL adapter (composite indexes + 64-entry statement cache) with `abi.txt` safety guard and automatic `sql.js` WASM fallback, migrations, 7-day OCR expiry, `:memory:` Demo Mode reset hooks, and encrypted settings.
- `src/renderer/` — Code-split React UI (`PetOverlay` loaded eagerly; `DashboardApp`, lazy `OpenUiRecapView`, `DayReplayTab`, `YearInBlipsView`, `Onboarding`, and `SettingsView` loaded via `React.lazy`), with build-time stripping of external OpenUI CDN/telemetry constants in `vite.config.ts`.
- Additional docs: [docs/OPENUI.md](docs/OPENUI.md) (OpenUI recap specification & safety validation), [docs/NETWORK.md](docs/NETWORK.md), and [docs/PERFORMANCE.md](docs/PERFORMANCE.md).
- `web/` — Pre-rendered static React + Vite product website deployed at [meetblip.vercel.app](https://meetblip.vercel.app/).

---

## Development, Testing & Packaging

### Installation

```bash
git clone https://github.com/pritpatel2412/Blip.git
cd Blip
npm install
```

### Development

```bash
# Build renderer (Vite) + Electron main/test TypeScript outputs
npm run build

# Launch Blip locally with Electron
npm start
```

### Testing

```bash
# Restore plain-Node better-sqlite3 prebuild if you previously ran `npm run rebuild` or `npm run dist`
npm run rebuild:node

# Run all unit & integration tests (classifier, privacy redactor, Groq backoff/fallback, drift, bounds, DB, summaries)
npm test
```

### Packaging & Native Module Rebuild

```bash
# Compile better-sqlite3 for the local Electron ABI (also invoked automatically by `npm run dist`)
npm run rebuild

# Build unsigned Windows 11 NSIS installer -> release/Blip-Setup-<version>.exe
npm run dist
```

> **Database & OCR Fallback Behavior:** Under Electron, `src/db/database.ts` loads native `better-sqlite3` in WAL mode only when `abi.txt` verifies an exact ABI match (preventing process crashes) and falls back cleanly to `sql.js` WASM under plain Node or Application Control restrictions. Similarly, `npm run dist` stamps the Electron-ABI binary; run `npm run rebuild:node` afterward before executing `npm test` on plain Node if needed (note: `npm test` automatically runs under `sql.js` when an Electron-ABI build is detected).

---

## Performance & Resource Benchmarks

### Benchmark Hardware & Methodology

- **Test Machine:** Windows 11 on Dell Inspiron 14 5430 · 13th Gen Intel Core i5-1335U · `16 GB` RAM · Intel Iris Xe (integrated GPU, no discrete GPU).
- **Methodology:** Steady CPU, RAM, capture tick latency, and OCR engine telemetry were measured across `scripts/perf-v105-baseline.mjs` 3-run `36s` idle/busy medians, a `10-minute` rapid alt-tab stress run, and a `30-minute` (`1800s`, `119` samples) continuous soak with `50` seeded local rules under isolated `BLIP_USER_DATA_DIR` profiles ([docs/PERFORMANCE.md](docs/PERFORMANCE.md)). SQLite microbenchmarks compare native `better-sqlite3` WAL vs. the legacy `sql.js` full-DB export path on a 20,000-row seeded database, and Tesseract numbers measure cold vs. warm fallback runs of bundled `eng.traineddata.gz`. Results vary across CPUs, disk speed, and foreground workloads.

| Metric | Measured Result (`v1.0.9`) | Target / Budget |
|---|---|---|
| Average CPU (`30m` soak / `3-run` idle median) | **1.88%** (`1.84%` p50) / **0.94%** idle | `< 3%` target (`< 5%` hard limit) |
| Working-set RAM (`30m` soak avg / short busy & idle) | **302.1 MB** (`+2.19 MB/hr`, peak `357.2 MB`) / **313.5–324.6 MB** | `< 400 MB` across all processes |
| Capture tick latency (`30m` soak `p50` / `p95`) | **2 ms / 4 ms** (`<0.05 ms` p95 across 300 user rules) | `< 5 ms` p95 budget (`< 50 ms` hard) |
| Overlay animation cadence | **60.7 fps** (`55 ms` max long-task on 720-row Day Replay) | `60 fps` (`< 100 ms` long-task) |
| Primary cropped WinRT OCR (`43/43` soak samples) | **520 ms p50 / 668 ms p95** (`0` Tesseract fallbacks) | Off-tick async worker |
| Native `better-sqlite3` WAL (`20k` segments microbenchmark) | **113 ms** inserts, **18 ms** full-day scan, **0.8 ms** timeline query | Avoids `~2.1s` `sql.js` insert / export stall |
| Bundled `tesseract.js` fallback (`eng.traineddata.gz`) | **469 ms** cold / **71 ms** warm (`0` network calls) | Used only when Windows WinRT OCR is unavailable |

---

## License & Code Signing Policy

Blip is open-source software licensed under the [MIT License](LICENSE).

Free code signing is provided by [SignPath.io](https://signpath.io), using a certificate by [SignPath Foundation](https://signpath.org). Release binaries are built exclusively on GitHub-hosted runners (`windows-2022`) from this public repository, and will not transfer any unauthorized or proprietary code.
