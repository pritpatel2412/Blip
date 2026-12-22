# Changelog

All notable changes to Blip are documented in this file.

## [1.0.9] - 2026-12-22

### Added
- **Portable Windows Build (`Blip-Portable-1.0.9.exe`)**: Added a standalone x64 portable executable target alongside the NSIS installer so Blip can run directly without installation.
- **On-Device Diagnostics & Redacted Bug Reporting (`src/main/diagnostics.ts`)**: Added crash logging hooks (`uncaughtException` / `unhandledRejection`), a **Tray → Report a Bug** entry, and a **Settings → Report Bug / Send Logs** modal displaying system diagnostics and an automatically redacted tail of `blip-app.log` (API keys, JWTs, emails, phone numbers, URLs with queries, and 6+ digit numbers masked locally). Includes one-click **Email to Developer**, **Copy Report**, and **Open Log Folder** actions.
- **Live Taskbar & In-App Progress Indicators**: Wired Windows taskbar progress (`BrowserWindow.setProgressBar`) and a 3px animated header/Settings progress hairline to auto-update downloads and active focus sprints.
- **Keyboard Shortcuts Guide & Tray Accelerators**: Added `Ctrl+1`–`Ctrl+6` tab switching, `Ctrl+,` Settings, `Esc` modal closing, tray menu accelerator labels, and a **`?` Keyboard Shortcuts** modal in the Dashboard header.
- **User Manual (`docs/USER_MANUAL.md`)**: Added a concise end-user guide covering installation, portable mode, controls, privacy shield, shortcuts, and bug reporting.

### Changed & Fixed
- **Themed In-App Confirmation Modal & Status Toasts**: Replaced native browser `window.confirm`/`alert` dialogs when wiping local data with a native-style dark confirmation modal and pill status toast notifications.
- **Actionable Tooltips**: Added clear hover tooltips with keyboard shortcut hints across Dashboard tabs, Pause/Resume, Shortcuts, Settings, and Diagnostics controls.
- **Diagnostics Unit Tests (`src/tests/diagnostics.test.ts`)**: Verified missing-log fallback, sensitive token redaction counts, and length-bounded `mailto:` URI generation (`123/123` passing tests).

## [1.0.8] - 2026-12-15

### Added
- **Generative Nightly Recap ("Blip Draws Your Day")**: Replaced the static Nightly text card with a lazy-loaded OpenUI Lang recap (`@openuidev/react-lang@^1.3.0` + `@openuidev/lang-core@^1.3.0`, Framer dark pixel-art component library, streaming SSE Groq support with a `20s` timeout and `3/day` manual regeneration cap, automatic offline `buildDeterministicOpenUiRecap` templates, `"Under the hood"` live DSL inspector + offline replay, and one-click **Set as tomorrow's first step** (`@SetFirstStep`) action).
- **Grounded Numbers & OpenUI Validation (`src/shared/openui/validator.ts`)**: Deterministic AST safety validator enforcing component/action whitelists (`9` components, only `@SetFirstStep`), size bounds, prompt sanitization, no HTML/URL/markdown injection, and strict numeric grounding against SQLite aggregates.
- **Allowlisted Nightly Recap Share Card PNG (`src/main/activity/shareCard.ts`)**: One-click **Share PNG** export rendering pet art, Focus Score, active hours, longest streak, meetings, and category distribution locally with zero window titles, URLs, OCR, or goal text.
- **Call Awareness (`src/capture/callAwareness.ts`)**: Reads Windows `HKCU` `CapabilityAccessManager\ConsentStore\microphone` and `webcam` (cached every `5s` inside the persistent PowerShell helper, plus title fallback) to classify active calls as `meeting`, keep Focus Score neutral (`scoreEligibleMs`), keep the pet calm, suppress drift nudges during calls, and include meeting stats in Nightly Recap (toggleable in Settings).
- **Day Replay Tab (`src/renderer/replay/DayReplayTab.tsx`)**: Lazy-loaded timeline scrubber with ~20s Play/Pause playback, coalesced color strips, windowed virtual segment list (`46px` rows), and one-click **On-goal / Drift / Meeting** corrections with Undo reusing existing `v1.0.7` rules.
- **Developer & Demo Mode (`BLIP_DEMO=1`)**: Isolated `:memory:` SQLite demo dataset accessible via `BLIP_DEMO=1` or clicking the Settings version label 5 times (`docs/DEMO_SCRIPT.md`).

### Changed & Fixed
- **Window-Rect Cropped OCR (`src/capture/windowRect.ts`)**: Crops WinRT screen capture to the active foreground window frame (`DWMWA_EXTENDED_FRAME_BOUNDS`) clamped cleanly across DPI scales (`100%–200%`) and multi-monitor virtual bounds, skipping minimized windows and falling back to full-screen only on error.
- **Narrow Non-Browser OCR Skip**: Skips OCR cleanly on deterministic `'rule'` / `'user-rule'` desktop apps while always keeping OCR active for browsers so post-OCR privacy/incognito blocklist scrubbing remains enforced.
- **Battery-Aware Profile (`powerMonitor`)**: Automatically scales capture intervals (`1.5x`) and OCR intervals (`2x`) when running on battery (`on-battery` / `on-ac` events, toggleable in Settings).
- **Instant Template Drift Nudges**: Removed synchronous up-to-3s LLM rephrase waits on `triggerNudge`, delivering instant `<5ms` template bubbles and deterministic simulated-clock expiration.
- **Bounded Classification Batches**: Caps LLM unknown-window classification batches at `30` windows per call (`MAX_CLASSIFY_BATCH_SIZE = 30`).
- **Build-Time OpenUI CDN/Telemetry Strip (`vite.config.ts`)**: Strips bundled CloudFront/PostHog tokens inside `@openuidev/lang-core` during Vite builds so production bundles contain zero external CDN, font, or telemetry URLs.
- **OpenUI Security & Legacy DB Compatibility**: Added 260-case OpenUI fuzzing, injection, offline, 429/timeout, and pre-`v1.0.8` `daily_summaries` upgrade tests (`openuiSafety.test.ts`, `openui.test.ts`, `phase5Upgrades.test.ts`, `demoAndShare.test.ts`).

## [1.0.7] - 2026-12-11

### Added
- **Blip learns you** local-first personalization suite (`src/main/learn/*`, `src/renderer/learn/*`, `src/shared/learn/*`, `src/strings/blip-learns.en.json`): stores up to `300` local `userRules` (`app` / `domain` / `keyword`) and `learn` settings in SQLite `settings` KV with zero DB schema changes.
- **Deterministic Precedence & O(1)/O(k) Lookup:** `userRules` (`domain > keyword > app`) > `rules.json` > `classification_cache` > LLM/fallback, with `<0.05 ms` p95 lookup latency and 30s-batched hit flushes (`+ will-quit`).
- **One-Click Corrections, Today Recalculation & 10s Undo:** Interactive `[On-goal] [Drift]` and `[Fair] [Not fair]` feedback inside the non-focus-stealing (`focusable: false`) Pet Overlay bubble and Today Live Activity Stream, modal preview (`"I'll remember: ..."`), optional today-only segment recalculation with 10s Undo snapshots (past days never rewritten), and Settings **My corrections** search/edit/delete panel.
- **Idle & Break Guard + Focus Loop Smoothing:** Freezes drift timers during away breaks/locks, welcomes users back once after `10+` minutes (`60s` nudge grace), smooths 105s ring-buffer hysteresis (`30s` support-app grace, `40s` recovery, `20m` cooldown) to cut false-drift nudges, and adds `Coding` / `Writing` / `Studying` / `Design` Goal starter templates backed by shared `focusAttribution.ts`.
- **Teach-Me Scheduler & Capture/OCR Denylist:** Bounded `<=3/day`, `>=90m` cooldown `"Is <matcher> on-goal?"` `[On-goal] [Drift] [Skip]` (`7-day` snooze) overlay prompt for `300s+` unruled fallback activities, plus default Messaging / Email / HR & Finance + custom **Apps Blip never reads screen text from** OCR/screenshot denylist that still logs app/title metadata locally.
- **What Blip Learned Dashboard Card & `SHA256SUMS.txt`:** Lazy-loaded Today card showing allowlisted top 3 rules, corrections count, and honest fair/not-fair ratio, plus release `SHA256SUMS.txt` generation in `.github/workflows/release.yml` and [docs/PERFORMANCE.md](docs/PERFORMANCE.md).

### Fixed
- **Windows Chromium UIA Fail-Closed Guard & WinRT JSON Control-Char Fix (`src/capture/activeWin.ts`, `src/capture/captureManager.ts`):** Bounded `WinBlipPrivacy` UIA tree traversal (`depth <= 4`, `40` nodes, `200 ms` budget) with `[WinBlip]::TrimMemory()`, failing closed (`isPrivate = true` with `15 s` cooldown -> skip capture) whenever the traversal cap or UIA errors hit; sanitized ASCII C0 control characters (`[\x00-\x1f\x7f]`, such as `\u0007` BEL emitted by WinRT OCR) in `PS_DAEMON_SCRIPT` and `parsePsDaemonLine()` with UTF-8 console output without resetting `Console.In`, eliminating `12 s` queue stalls and unnecessary Tesseract fallbacks.

## [1.0.6] - 2026-12-09

### Added
- **Year in Blips** lazy-loaded Dashboard tab (`src/main/activity/*`, `src/renderer/activity/*`, `src/strings/year-in-blips.en.json`): a 53-week Monday-start local dark-mode activity heatmap over existing SQLite data (`segments`, `goals`, `daily_summaries`, `settings.yearInBlips`) with zero schema changes.
- Metric segmented toggle (`Focus minutes` | `Goals done`), self-calibrated quartile levels (`15m` minimum, fixed fallback under 8 active days), level legend (`napping`, `warming up`, `cruising`, `in the zone`, `legend`), hollow dotted squares for days with zero recorded activity, and "How is this counted?" popover.
- Streak tracking (configurable threshold defaulting to `30m`), best-day pet crown, one-time `7`/`14`/`30`-day celebrate pose milestones, offline pet messages, stats cards, keyboard arrow navigation, clicked-day drilldown panel (hourly bars, Focus Score, goals done, nightly recap), Settings off switch, and privacy-allowlisted PNG share card (`Save as image`).
- Companion-matched dark-mode color palettes across all 10 pets (`Mochi`, `Yuzu`, `Pip`, `Boba`, `Minty`, `Blinky`, `Bandit`, `Cosmo`, `Spore`, `Sir Pickle`), WCAG-verified (`>= 3.0:1` levels vs `#111114`, `>= 4.5:1` `#1F1A17` ink on `L3` buttons) across the heatmap grid, day-detail panel, and share card.

## [1.0.5] - 2026-12-07

### Added
- Automatic in-app background updates via `electron-updater` and GitHub Releases (`src/main/updater.ts`): checks cleanly 15s after launch and every 6h without blocking cold startup, downloads `.blockmap` delta updates quietly, notifies via the pet speech bubble / Dashboard banner / tray menu, and installs smoothly on **Restart & Update** (or app quit).
- User controls for automatic updates in Onboarding (`Confirm Privacy Blocklist` step), **Settings → App & System** (`Automatically check and download Blip updates in the background`), and **Settings → About Blip** (**Check for Updates** / **Restart & Install**), plus `docs/NETWORK.md`.

### Fixed
- Standardized NSIS installer artifact naming to `Blip-Setup-${version}.${ext}` (`package.json`, `release.yml`, and website download links) so `latest.yml`, `.blockmap`, and GitHub Release download URLs match identically instead of mismatching spaces vs dots.
- Added post-signing `sha512` and `size` refresh for `release/latest.yml` in `.github/workflows/release.yml` so SignPath-signed installers pass `electron-updater` checksum verification cleanly.

## [1.0.4] - 2026-12-07

### Fixed
- Fixed daily Focus Score pinning at `0 / 100` or capping prematurely at `-25` across multi-hour workdays: scaled daily switch penalty in `src/classify/classifier.ts` (`computeTodaySummaryFromDb`) by active hours (`Math.max(1, totalActiveMs / 3600000)`), and excluded brief `<10s` Alt+Tab flyovers from context-switch penalties while preserving exact active-time accounting.
- Expanded offline built-in `coding` and `learning` keyword rules in `src/classify/rules.json` (`deepseek`, `huggingface`, `vercel`, `supabase`, `cursor`, `windsurf`, `netlify`, `npmjs`, `pypi`, `cloudflare`, `docker`, `react.dev`, `typescriptlang`, etc.) so fresh offline installs without an LLM key classify modern dev/AI workflows immediately instead of defaulting to `Browsing-Unknown`.

### Verified
- Verified the clean Windows installer runtime bundles all dependencies (`better-sqlite3`, `sql.js`, `tesseract.js` + `eng.traineddata.gz`, and Windows built-in PowerShell/WinRT OCR) with zero external downloads required.

## [1.0.3] - 2026-12-07

### Fixed
- Fixed Blip staying stuck on `Observing...` after launching `v1.0.2` on Windows: adding UIA private-browser detection pushed PowerShell `-EncodedCommand` past Windows's 32,767-character command-line limit (`ENAMETOOLONG`). Switched the helper launch in `src/capture/activeWin.ts` to a 105-character `-Command` bootstrap reading the base64 script via `stdin`, added explicit helper-spawn error logging, and added a regression test in `src/tests/capture.test.ts`.

## [1.0.2] - 2026-12-07

### Added
- Windows UI Automation private-browsing detection (`WinBlipPrivacy`) for Chrome Incognito, Edge InPrivate, Brave Private, Firefox Private Browsing, Opera, Vivaldi, and Arc — catching incognito tabs, searches, and chats even when native Win32 titles omit `(Incognito)` (`0 ms` cached repeat ticks per window handle), plus pre-capture abort inside WinRT `OCR_WIN`.
- Shared `parseBlocklistText()` parser (`src/shared/blocklist.ts`) supporting comma, newline, and semicolon keywords with Unicode dash normalization across Onboarding, Settings, and DB storage.
- Live post-OCR blocklist scrubbing (`CaptureManager`) that deletes any newly created segment if on-screen OCR text reveals a blocklisted keyword or browser incognito banner (`You've gone incognito` / `InPrivate browsing`).

### Fixed
- Fixed Chrome Incognito tabs and web searches being logged after navigating past the New Tab page.
- Fixed Settings Blocklist edits getting dropped when navigating back to the Dashboard within the save debounce window (now `150 ms` debounce with automatic flush on blur and unmount, live `applySettingsSideEffects` scrubbing, and active keyword count indicator).
- Fixed Blip's own window (`Blip - Your tiny workday buddy` with ASCII hyphen `-`) getting logged as `Admin` by checking process PID, `app === 'blip'`, and dash-normalized window titles.

## [1.0.1] - 2026-12-06

### Added
- Native Windows WinRT `Windows.Media.Ocr` primary OCR path with offline bundled `tesseract.js` (`eng.traineddata.gz`) fallback and 3-minute idle teardown.
- Native `better-sqlite3` WAL database adapter (`abi.txt` safety guard + `sql.js` automatic fallback), composite indexes, 64-entry statement cache, single-pass daily summary aggregation, and revision-gated IPC timeline caching.
- `React.lazy` renderer code-splitting so `PetOverlay` does not parse `DashboardApp`, `Onboarding`, or `SettingsView` on launch.
- Pure overlay geometry bounds helper (`src/main/overlayBounds.ts`), fixed-size `setBounds` positioning to prevent Windows 125%/150% DPI window height drift, display-metric change clamping, and `Ctrl+Alt+R` (`Reset Pet Position`) rescue hotkey + tray/pet context menu actions.
- Clear field labels (`Goal title (required)` / `Optional app keywords`) and inline validation feedback in the Dashboard Goals form.

### Fixed
- Fixed double-click taskbar hops and drags drifting off the bottom edge of scaled Windows displays.
- Fixed Release CI workflow (`windows-2022` runner + job `env:` secret checks) so tagged builds publish `Blip.Setup.<version>.exe` cleanly.

## [1.0.0] - 2026-12-02

### Changed
- Renamed PET to Blip (`"Blip. Your tiny workday buddy."`), updating package identity (`blip` / `com.blip.app`), Windows installer metadata (`Blip Setup <version>.exe`), application windows, tray menu, onboarding, settings About section, prompts, and documentation.
- Added one-time automatic `userData` migration from legacy `pet-desktop` (`pet.db`) to `blip` (`blip.db`) while keeping the original data directory intact as a backup, schema version v2 metadata tracking, legacy login-item cleanup, and `BLIP_DEBUG` with deprecated `PET_DEBUG` fallback.
