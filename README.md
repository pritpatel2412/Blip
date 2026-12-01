# PET — Privacy-First Desktop AI Companion for Windows 11

PET is a lightweight, privacy-first Windows 11 desktop companion built with **Electron + TypeScript + React (Vite)**. It quietly observes active window context, runs local OCR in memory (never touching disk), displays an animated pixel pet that reacts to your focus, detects goal drift, and generates nightly & weekly reviews using **Groq** (or 100% offline rules & templates).

---

## Key Features & Privacy Guarantees

- **Zero Disk Screenshots:** Screen thumbnails (downscaled to `<= 1280px` width) are captured strictly in RAM, passed to local `tesseract.js` OCR, and dereferenced immediately. **No screenshot file is ever written to disk or sent over the network.**
- **Local Privacy Redactor (`src/main/privacy/redactor.ts`):** Before any text leaves your machine, PET automatically masks:
  - Email addresses (`[EMAIL]`)
  - Phone numbers (`[PHONE]`)
  - URLs with query strings (`[URL_REDACTED]`)
  - 6+ digit numbers (`[NUMBER]`, e.g., OTPs, bank account fragments)
  - API keys & tokens (`gsk_`, `sk-`, `AIza`, JWTs, 32+ char hex/base64 strings -> `[KEY_REDACTED]` / `[TOKEN_REDACTED]`)
- **Titles-Only Mode:** Toggleable in Settings to completely skip OCR and send only app name + window title.
- **Blocklist & Incognito Shield:** Password managers (`1password`, `bitwarden`, `keepass`, etc.), banking terms, and private/incognito browsing windows are skipped completely (no screenshot, no OCR, no DB entry).
- **Encrypted Key Storage:** API keys are encrypted locally using Electron `safeStorage` (Windows DPAPI) — never stored in plain text, never logged, never bundled.
- **View Last Payload & One-Click Wipe:** Inspect the exact redacted JSON payload sent to the LLM in Settings, or wipe all local data anytime with **Delete all my data**.
- **Works Offline (₹0 Cost):** If no API key is set, quota is reached, or offline, PET runs seamlessly via local rules, cache, and code-generated summary templates (`NullProvider`).

---

## Groq AI Setup (Free Tier)

PET uses **Groq** (`https://api.groq.com/openai/v1/chat/completions`) by default:
- **Classification model:** `llama-3.1-8b-instant`
- **Summary model:** `llama-3.3-70b-versatile`
- Automatic startup verification via `GET /models` (falls back to any available Llama model if needed), plus exponential backoff honoring `Retry-After` on HTTP 429 / 5xx and optional Gemini fallback (`GeminiProvider`).

### 3-Step Groq API Key Guide
1. Open **[https://console.groq.com/keys](https://console.groq.com/keys)** and sign in (free account).
2. Click **Create API Key** and copy your `gsk_...` key.
3. Paste it into PET during **Onboarding** or in **Settings → AI Provider Chain & Credentials**, then click **Test key**.

---

## Exactly What Data Is Sent When AI Is Enabled

- **Images:** Never sent.
- **5-Minute Batch Classification (unknown windows only):**
  - App name (e.g., `chrome`)
  - Window title (redacted)
  - Up to 300 characters of redacted OCR text (omitted entirely if *Titles Only Mode* is enabled)
- **Nightly Summary (`22:00` default, or catch-up on launch):**
  - Compiled daily aggregates only (active hours, category durations, top 5 app names, longest focus streak, context-switch count, goal completion %, best/worst hour) plus up to 10 notable redacted activity labels — **never raw OCR**.

---

## Architecture (`src/`)

- `src/main/` — Electron main process, tray icon, global pause hotkey (`Ctrl+Alt+P`), rotating safe logger, `llm/` (`LLMProvider`, `GroqProvider`, `GeminiProvider`, `NullProvider`, `LLMManager`), `privacy/` (`redactor.ts`, `payloadTracker.ts`)
- `src/capture/` — 5-second active window loop (`activeWin.ts`), idle/lock detection, in-memory `desktopCapturer`, `tesseract.js` OCR (`ocrWorker.ts`)
- `src/classify/` — Editable `rules.json` (app/title/URL), normalized cache, 5-minute single-request LLM batching, hourly focus scoring
- `src/goals/` — Morning ritual (1–3 goals), 25/50m focus sprints, configurable drift detection
- `src/pet/` — 8-state machine (`idle`, `focused`, `distracted`, `sleepy`, `celebrate`, `alert`, `sleeping`, `thinking`), mood (0–100), 3 growth levels, encouraging nudge templates
- `src/summary/` — Daily aggregates, strict JSON LLM summary + code template fallback, catch-up on wake/launch, weekly review comparison
- `src/db/` — SQLite persistence with schema migrations, 7-day OCR snippet auto-expiry, and encrypted settings
- `src/ipc/` — Typed IPC channels and handlers
- `src/renderer/` — React + Vite UI (`PetOverlay.tsx`, `DashboardApp.tsx`, `Onboarding.tsx`, `SettingsView.tsx`)
- `assets/pets/` — Transparent 128×128 pixel sprites + `manifest.json` for `cat` (Mochi) and `dog` (Bento)

---

## Development, Testing & Packaging

```bash
# Install dependencies
npm install

# Build renderer (Vite) + Electron main/tests (TypeScript)
npm run build

# Run all unit tests (classifier, redactor, Groq 429 backoff & fallback chain, drift, pet state, summary)
npm test

# Launch the desktop app locally
npm start

# Package unsigned Windows 11 NSIS installer (.exe in release/)
npm run dist
```

### Controls
- **Right-click pixel pet:** Native menu (Pause/Resume, 25m/50m Focus Sprint, Open Dashboard, Settings, Quit)
- **Double-click pixel pet or tray icon:** Open Dashboard
- **Drag pixel pet:** Move anywhere on screen (position is remembered)
- **Global Hotkey (`Ctrl+Alt+P`):** Instantly pause/resume capture

---

## Acceptance Checklist

- [x] Runs cleanly within < 5% average CPU and < 400 MB RAM budget.
- [x] No screenshot file ever exists on disk (captured strictly in memory for OCR and discarded).
- [x] Works completely offline with no API key (`NullProvider` uses rules + code-generated summary templates).
- [x] Pet transitions cleanly across `idle`, `focused`, `distracted`, `sleepy`, `sleeping`, `celebrate`, `alert`, and `thinking`.
- [x] Nightly summary generates at scheduled time and catches up automatically on next launch if PC was off/asleep.
- [x] Pause hotkey/menu, blocklist filtering, privacy redactor, "View last payload", and "Delete all my data" all work end to end.
