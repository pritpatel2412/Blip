# Blip — Feature Audit for the Launch Video

Every claim in `demo/out/` outputs is checked against this audit. Status: **works** (implemented and shipped in the code), **partial** (implemented with limits noted), **missing** (not in the code — the video must not show or claim it).

Sources: `D:\Pet` repo on branch `demo-video`, commit `6b4755a` base. Product: Electron 33 + TypeScript + React 19 (Vite), Windows 11, `package.json` name `blip` v1.0.0.

## 1. Feature status

| Feature | Status | Where | Notes for the video |
|---|---|---|---|
| Onboarding wizard | works | `src/renderer/Onboarding.tsx`; shown when `hasConsented` is false (`src/main/index.ts:424-425`) | 4 steps: Privacy → Companion → Groq AI → Blocklist. Privacy step has the checkbox "I understand what is processed locally and consent to run Blip." **No goal-setting step in onboarding.** |
| Pet picker (10 pets) | works | `Onboarding.tsx` step 2, grid of `PET_CATALOG` (`src/shared/pets.ts`); also SettingsView "Pet Character" select | All 10 pets have full 8-state sprite sets under `assets/pets/<id>/`. |
| Goals / "morning ritual" | works (label only) | `src/goals/goalManager.ts`; UI card "Today's Top 1–3 Goals" labeled "Morning ritual" in `DashboardApp.tsx` (Goals & Focus tab) | Real fields: text, category chips (coding/writing/learning/communication/admin), optional apps, done checkbox. **"Morning ritual" is UI copy — there is no time-of-day ritual engine.** |
| Pet states | works | `src/pet/petStateMachine.ts`; 8 states `idle, focused, distracted, alert, celebrate, sleepy, sleeping, thinking`; sprites per state | State logic is real: focused after 10s on-goal, distracted after off-goal ≥10min (or 15s media/social), sleepy late night/idle ≥5min, sleeping idle ≥10min, alert on nudge, celebrate on taps/goal done. |
| Pet mood / XP / level | works | mood 0–100, XP, level 1–3 from trailing 7-day focus share (`petStateMachine.ts:125-161, 261-293`) | Mood tick: +1/min focused, −1/min off-goal. **Level re-evaluates only at app startup.** |
| Drift nudges | works | `goalManager.checkSegmentDrift` + `petStateMachine.triggerNudge`; 6 gentle templates in `src/pet/nudgeTemplates.ts`; default max 6/day, ≥20 min apart, suppressed in meetings/fullscreen | Real template shown in the video: "Notice you wandered off a bit — no worries at all! Let's take one small step forward." Nudges may be LLM-rephrased with a 3 s budget, else the template is used. |
| Focus sessions | works | `goalManager.startFocusSession` (25/50 min), tray + pet context menu + Goals & Focus tab ("Start 25m Sprint") | **In-memory only — not persisted across restarts.** |
| Dashboard timeline | works | `DashboardApp.tsx` Today tab: "Today's Focus Score" (x/100), "Total Active Time", "Context Switches", "Category Breakdown", "Hourly Focus Cadence", "Live Activity Stream"; `timeline:getToday` in `src/ipc/handlers.ts` | All panels rebuilt in the video show these real labels. |
| Nightly summary | works | `src/summary/summaryManager.ts` + `summaryAggregator.ts`; scheduled at `summaryTime` (default 22:00), catch-up on launch | Real fields: `headline`, `wins` (≤3), `time_sinks` (≤2, shown as "Attention Traps"), `one_experiment_for_tomorrow`, `pet_message`, aggregates. **No "open loops" field and no separate "tomorrow's first step" — the experiment field is the next step.** Falls back to a local template when offline. |
| Weekly review | works | `summaryManager.getWeeklyReview()` — computed locally, no LLM | This week vs last week: active hours, focus score %, top category + 3 insights. On-demand in the Weekly tab only. |
| Pause | works | tray menu, dashboard header, pet hover bar, global hotkey (default `Ctrl+Alt+P`), `captureManager.setPaused` | Also auto-pauses on lock/suspend. |
| Blocklist | works | settings `blocklist` (defaults include password managers, banking terms, incognito), applied to app+title+URL in `captureManager.isBlocklisted` | Blocklisted windows are skipped entirely. |
| Delete all data | works | `db:wipeAllData` → `wipeAllUserData()` (`src/db/database.ts:390-409`); button in Settings "Audit & Data Maintenance" | Deletes segments, goals, summaries, usage stats, cache, saved API keys; resets pet level/mood/XP. |
| Settings | works | `SettingsView.tsx`: Privacy & Capture Shield (Titles Only Mode, Blocklist Keywords), AI Provider & Credentials (Groq/Gemini keys + provider order + model IDs + daily usage), Companion/Timing/System, Audit & Data Maintenance, About | API keys stored encrypted via Electron `safeStorage` (Windows DPAPI); UI shows "● Encrypted with safeStorage". |
| Tray | works | `src/main/index.ts:306-329` | Menu: pause/resume, hop pet, 25m focus session, dashboard, settings, quit; tooltip "Blip — Your tiny workday buddy". |
| Voice / microphone features | **missing (by design)** | grep across `src/` finds no mic/STT/TTS in the product | The video must not show or mention voice features inside the app. |

## 2. Privacy claim ledger (video may say exactly this)

Verified in code:

1. **Screenshots never touch disk.** `captureManager.takeScreenshotThumbnail()` captures an in-memory JPEG thumbnail (≤900 px, quality 75, `desktopCapturer`), hands it to OCR, then releases the buffer (`captureManager.ts:188-214, 307-336`). Comment in code: "In-memory JPEG buffer only ... never written to disk". (Note: the README says "1280 px max" — the code caps at 900; the video says only "read and deleted".)
2. **OCR runs on-device.** tesseract.js worker in the main process (`src/capture/ocrWorker.ts`), no upload. The recognized text snippet (≤1500 chars) is stored in the local database and **auto-cleared after 7 days** (`cleanOldSnippets`, `database.ts:378-382`, every 12 h).
3. **History is stored locally.** Single local SQLite file (`blip.db` in the user-data folder, sql.js). Nothing about activity is uploaded.
4. **Outbound LLM text is redacted first.** `LLMManager.chatJSON` runs `redactText()` (emails, phones, URLs with query strings, API keys, JWTs, long tokens, 6+ digit numbers) before any provider call (`src/main/llm/index.ts:119-123`, `src/main/privacy/redactor.ts`).
5. **An LLM only receives text if the user configures a key.** Providers: Groq (default), Gemini, or the `null` provider — with no key configured the app runs fully offline with local rules/templates (`src/main/llm/null.ts`, provider order `['groq','gemini','null']`). When a key is set, redacted classification/summary/nudge text is sent to the provider's API. **Therefore the video never claims "nothing leaves your device" without qualification.**
6. **The user can inspect the last payload sent** (in-memory history of the last 10 payloads) — "View last payload sent to LLM" in Settings.
7. **Titles-Only Mode** skips screenshots/OCR entirely and works from window titles alone.
8. **Pause, blocklist, and Delete-all-data** all exist (see table above).

On-screen wording used in the video (scene 8): "Screenshot → read → deleted. Never saved to disk." and "Pause. Block apps. Delete everything." — both fully supported.

## 3. Assets

- **Logo**: `assets/brand/blip-logo-transparent.png` (512×512, transparent, ink `#1d1613` art: circle mark + pixel star + rounded wordmark), `blip-logo.png`, `logo-source.png`, `icon.ico`, `tray.png` (16×16). Used as-is in the video; never redrawn.
- **Sprites**: `assets/pets/{cat,dragon,axolotl,capybara,boba,tardigrade,eyeball,mushroom,pickle,raccoon}/` × 8 states each (`idle, focused, distracted, alert, celebrate, sleepy, sleeping, thinking`), 256×256 PNGs, art region 236×248 bottom-aligned. All 10 present — **no missing pet assets**. The video crops each sprite to the shared 236×248 art region (lossless, integer pixels) and renders with `image-rendering: pixelated` at integer scales only.
- **Fonts**: the app CSS declares `'Inter'` but ships no font files and no font link. The video follows the launch brief's type direction (one rounded geometric sans — Fredoka, vendored locally in the composition) and uses the brand palette below. The app's own UI is dark (`--canvas: #050507` … gradient spotlights); the video deliberately uses the flat launch palette per the brief — this is a styling decision, not a claim about the app's UI theme.

## 4. Launch palette (video visual system, from the brief)

Off-white `#F6F3EE`, ink `#1F1A17`, single accent coral `#FF6B4A`. Flat only: no gradients, no glow, no glassmorphism. (The logo's ink `#1d1613` sits on the same ink family and reads correctly on the off-white ground.)

## 5. Synthetic demo data

Fictional persona used throughout: a solo developer, "Maya", working on **fluxnotes** (a fictional offline note app). All windows, filenames, goals, timeline rows, scores and summary contents are invented in the composition — no real screen, window title, name, key, repo or message appears. Demo data lives entirely in the video composition; **no product-code changes were made** (no BLIP_DEMO flag needed — the app was never run or captured).

## 6. Known discrepancies to keep in mind

- Pet names in this repo's catalog: Mochi, Yuzu (capybara), Pip (axolotl), Boba, Minty (dragon), Blinky (eyeball), Bandit (raccoon), Cosmo (tardigrade), Spore (mushroom), Sir Pickle. The launch brief's roster uses Mint, Lotl, Capy, Tardi, Peeper for five of them — the video follows the brief's names (they appear only as labels under the real sprites), and this discrepancy is flagged here so marketing can align the app later.
- "Free for Windows. Launching today." in the close is launch copy supplied by the founder; the repo has no license/pricing metadata to verify it against (flagged, kept per brief).
- The only on-screen placeholder: the download link in the end card, shown as `[download link]`.

## 7. Things the video deliberately does NOT claim

- No traction: no user counts, download counts, ratings, reviews, testimonials, revenue, awards, logos, or "backed by" claims. No YC branding.
- No voice features in the product (the video itself has a voiceover; the product does not).
- No "open loops" field; no claim that summaries include one.
- No "nothing leaves your device" without the API-key qualification.
- No weekly-report export/email/scheduling claims (weekly review is on-demand, local).
- No persistence claim for focus sessions.
