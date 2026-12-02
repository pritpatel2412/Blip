# Blip — Privacy-First Desktop AI Companion for Windows 11

> **Blip. Your tiny workday buddy.**

Blip is a lightweight, privacy-first Windows 11 desktop companion built with **Electron, TypeScript, and React (Vite)**. It observes active window context, runs OCR locally in memory (never touching disk), and displays an animated pixel pet that reacts to your focus state. Blip detects goal drift, tracks daily and weekly activity, and generates nightly reviews using **Groq**, with a fully offline fallback based on local rules and code-generated templates.

---

## Key Features & Privacy Guarantees

- **Zero Disk Screenshots.** Screen thumbnails (downscaled to a maximum width of 1280 px) are captured strictly in RAM, passed to local `tesseract.js` OCR, and dereferenced immediately. No screenshot file is ever written to disk or transmitted over the network.
- **Local Privacy Redactor** (`src/main/privacy/redactor.ts`). Before any text leaves the machine, Blip automatically masks:
  - Email addresses (`[EMAIL]`)
  - Phone numbers (`[PHONE]`)
  - URLs with query strings (`[URL_REDACTED]`)
  - Numbers with 6 or more digits (`[NUMBER]`, e.g. OTPs, bank account fragments)
  - API keys and tokens (`gsk_`, `sk-`, `AIza`, JWTs, hex/base64 strings of 32+ characters) (`[KEY_REDACTED]` / `[TOKEN_REDACTED]`)
- **Titles-Only Mode.** When enabled in Settings, OCR is skipped entirely and only the app name and window title are processed.
- **Blocklist & Incognito Shield.** Password managers (1Password, Bitwarden, KeePass, etc.), banking terms, and private/incognito browsing windows are skipped completely — no screenshot, no OCR, no database entry.
- **Encrypted Key Storage.** API keys are encrypted locally using Electron `safeStorage` (Windows DPAPI) — never stored in plain text, never logged, never bundled.
- **Payload Inspection & Data Wipe.** Inspect the exact redacted JSON payload last sent to the LLM in Settings, or remove all local data at any time with **Delete all my data**.
- **Full Offline Operation.** Without an API key, when a quota is reached, or when offline, Blip continues to operate using local rules, the classification cache, and code-generated summary templates (`NullProvider`).

---

## Groq AI Configuration

Blip uses **Groq** (`https://api.groq.com/openai/v1/chat/completions`) by default:

- **Classification model:** `llama-3.1-8b-instant`
- **Summary model:** `llama-3.3-70b-versatile`

Model availability is verified at startup via `GET /models`, with automatic fallback to any available Llama model. Requests use exponential backoff, honor `Retry-After` on HTTP 429/5xx responses, and can optionally fall back to Gemini (`GeminiProvider`).

### Groq API Key Setup

1. Open [console.groq.com/keys](https://console.groq.com/keys) and sign in (a free account is sufficient).
2. Click **Create API Key** and copy the generated `gsk_...` key.
3. Paste the key during **Onboarding**, or later under **Settings > AI Provider Chain & Credentials**, then click **Test key** to verify connectivity.

---

## Exactly What Data Is Sent When AI Is Enabled

- **Images:** Never sent.
- **Batch Classification (every 5 minutes, unknown windows only):**
  - App name (e.g. `chrome`)
  - Window title (redacted)
  - Up to 300 characters of redacted OCR text (omitted entirely in Titles-Only Mode)
- **Nightly Summary (22:00 by default, or catch-up on launch):**
  - Compiled daily aggregates only: active hours, category durations, top 5 app names, longest focus streak, context-switch count, goal completion percentage, best/worst hour, and up to 10 notable redacted activity labels.
  - Raw OCR text is never sent.

---

## Architecture (`src/`)

- `src/main/` — Electron main process, tray icon, global pause hotkey (`Ctrl+Alt+P`), rotating logger, and the LLM layer (`LLMProvider`, `GroqProvider`, `GeminiProvider`, `NullProvider`, `LLMManager`), plus privacy components (`redactor.ts`, `payloadTracker.ts`)
- `src/capture/` — 5-second active-window loop (`activeWin.ts`), idle/lock detection, in-memory `desktopCapturer`, and `tesseract.js` OCR (`ocrWorker.ts`)
- `src/classify/` — Editable `rules.json` (app/title/URL rules), normalized classification cache, 5-minute single-request LLM batching, and hourly focus scoring
- `src/goals/` — Daily goals (1–3), 25/50-minute focus sprints, and configurable drift detection
- `src/pet/` — 8-state machine (`idle`, `focused`, `distracted`, `sleepy`, `celebrate`, `alert`, `sleeping`, `thinking`), mood (0–100), 3 growth levels, and nudge templates
- `src/summary/` — Daily aggregates, strict-JSON LLM summaries with code-template fallback, catch-up on wake/launch, and weekly review comparison
- `src/db/` — SQLite persistence with schema migrations, 7-day OCR snippet auto-expiry, and encrypted settings
- `src/ipc/` — IPC channels and handlers
- `src/renderer/` — React + Vite UI (`PetOverlay.tsx`, `DashboardApp.tsx`, `Onboarding.tsx`, `SettingsView.tsx`)
- `assets/pets/` — Transparent 256×256 pixel sprites plus `manifest.json` for ten companions: Mochi the Cat, Minty the Dragon, Yuzu the Capybara, Pip the Axolotl, Boba, Blinky the Angel Eye, Bandit the Raccoon, Cosmo the Space Bear, Spore the Glowshroom, and Sir Pickle the Knight
- `assets/brand/` — Official Blip logo (`icon.ico`, tray icon, rounded & transparent PNG marks)

---

## Development, Testing & Packaging

```bash
# Install dependencies
npm install

# Build renderer (Vite) + Electron main/tests (TypeScript)
npm run build

# Run all unit tests (classifier, redactor, Groq backoff & fallback chain, drift, pet state, summary)
npm test

# Launch Blip locally
npm start

# Package unsigned Windows 11 NSIS installer (release/Blip Setup <version>.exe)
npm run dist
```

### Controls

- **Right-click the pixel pet:** native menu (Pause/Resume, 25m/50m Focus Sprint, Open Dashboard, Settings, Quit)
- **Double-click the pixel pet or tray icon:** open Dashboard
- **Drag the pixel pet:** move it anywhere on screen (position is persisted)
- **Global hotkey (`Ctrl+Alt+P`):** instantly pause/resume capture

---

## Acceptance Criteria

- [x] Runs within a 5% average CPU and 400 MB RAM budget.
- [x] No screenshot file ever exists on disk (captured strictly in memory for OCR and discarded).
- [x] Operates fully offline without an API key (`NullProvider` uses rules and code-generated summary templates).
- [x] Pet transitions cleanly across `idle`, `focused`, `distracted`, `sleepy`, `sleeping`, `celebrate`, `alert`, and `thinking`.
- [x] Nightly summary generates at the scheduled time and catches up automatically on the next launch if the PC was off or asleep.
- [x] Pause hotkey/menu, blocklist filtering, privacy redactor, payload inspection, and data wipe all work end to end.
