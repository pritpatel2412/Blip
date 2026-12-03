# Code Review — Critical Bugs & Improvement Assessment

> Date: 2026-12-01 · Scope: commits `5799a21..2ad4fea` (quality/latency/perf fix series) · Effort: high
> Verification: `npm test` 33/33 pass (review agent also ran the suite ~1,500 times, 0 failures) · `npm run build` clean · top findings spot-checked against source
> ⚠️ Branch moved to `rename-to-blip` mid-review. Commits `e7e0d6e` (Phase 2 userData / schema v2 migration) and `5f786ac` (PET→Blip rename) were **not** reviewed — the migration commit changes the DB layer that bugs #1/#2 live in and needs its own review pass.

---

## Verdict: is it improved?

**Yes — big net improvement.** 17 of the 19 fixes planned in `docs/quality-latency-fixes.md` landed: persistent OCR worker, 45s debounced atomic DB writes, per-tick caches, targeted IPC, tray-menu rebuild guard, provider-level nudge aborts, `sandbox: true`, typed IPC surface, Google Fonts removed, etc.

**However:** the async-DB rewrite introduced 2 real data-loss bugs, and 2 pre-existing bugs are severe enough to matter for a privacy-first product.

---

## 🔴 Critical (fix before shipping)

### 1. Last ~45s of activity can be lost on quit — and a wipe can be silently undone
**File:** `src/db/database.ts` (persistAsync ~L61, persistSync ~L93)

`persistAsync` clears `dirty` **before** its I/O finishes. If the user quits while a write is in flight, `close()` sees `dirty=false` and skips its sync save; the async continuation then unlinks its `.tmp` file. The last 45s of segments/goals/settings never reach disk (or the whole DB, on first run). The sync and async writers also share the same `${filePath}.tmp`, so a mutation landing mid-write can race and the next launch reads a stale or mixed file (worst case: fails to open).

**Reproduced:** delayed write + `closeDatabase()` left the DB file unwritten; wipe + close restored deleted rows.

**Fix:** force a fresh synchronous export on close regardless of `dirty`; await/serialize the in-flight write instead of unlinking; unique tmp path per write.

### 2. "Delete all my data" reports success before the wipe is durable
**Files:** `src/db/database.ts:347` (`wipeAllUserData`), `src/ipc/handlers.ts:315` (`DB_WIPE_ALL_DATA`)

The wipe deletes rows in memory, then fire-and-forgets `void db.flush()`; the handler returns `true` immediately and Settings shows "permanently wiped". A force-kill/crash/power loss inside that async write leaves every deleted segment, goal, summary, OCR snippet, and `api_key_*` row on disk — all reloaded on restart.

**Fix:** make `wipeAllUserData`/the handler async and `await` the flush (or persist synchronously) before acknowledging the wipe. Privacy-critical.

### 3. One OCR failure breaks OCR for the rest of the session
**File:** `src/capture/ocrWorker.ts:64-68`

The new persistent singleton worker is a great fix, but `runOcr`'s `catch` neither resets `ocrWorker`/`workerPromise` nor re-arms the idle timer. One `recognize()` rejection (corrupt buffer, WASM/worker crash) → every later OCR silently returns `''` and the worker's tens of MB stay resident until app quit. The old per-job worker self-healed.

**Fix:** arm the idle timer in a `finally`; terminate and null the worker on errors so the next call recreates it.

### 4. Manual pause is silently discarded after sleep/resume *(pre-existing)*
**File:** `src/capture/captureManager.ts:64` (the `powerMonitor` 'resume' handler this commit edited)

The resume handler sets `this.isPaused = false` directly instead of going through `setPaused()`. User presses `Ctrl+Alt+P` for privacy, closes/reopens the laptop → capture silently resumes while tray/overlay still show the old paused state (listeners never notified).

**Fix:** distinguish auto-pause (suspend) from user pause; on resume, only clear the auto-pause, via `setPaused()` so listeners update. Privacy-critical.

### 5. Users west of UTC get the wrong day every afternoon *(pre-existing)*
**Files:** `src/goals/goalManager.ts:38`, `src/summary/summaryManager.ts:55`, `src/ipc/handlers.ts:235`

Day keys use `toISOString().slice(0,10)` (UTC) while day boundaries and the 22:00 scheduler use local time. In New York after 19:00 local: goals save under tomorrow, `TIMELINE_GET_TODAY` computes a future midnight and returns zero segments, the 22:00 summary writes an empty row for the wrong UTC day, and next morning's catch-up finds that row and skips the real yesterday summary.

**Fix:** one local-date helper (`getFullYear/getMonth/getDate`) used for goals, daily_summaries, timeline, and usage everywhere.

---

## 🟡 Should fix soon

| # | File | Issue |
|---|---|---|
| 6 | `src/capture/captureManager.ts:276` | Deferred OCR patch is a full-row UPDATE — it reverts a newer batch classification back to `browsing-unknown`. Use `UPDATE segments SET ocr_snippet = ? WHERE id = ?`. |
| 7 | `src/capture/captureManager.ts:266` | `ocrInFlight` latch has no timeout. One hung screenshot/OCR promise disables all capture for the session. Bound with a timeout; clear on stop/restart. |
| 8 | `src/pet/petStateMachine.ts:381` | Nudge no longer bounded to 3s overall — `timeoutMs: 3000` applies per provider attempt (Groq 429 backoff 1s+2s, then Gemini another 3s). Bubble can arrive ~6-10s late. Add an overall deadline. |
| 9 | `src/main/llm/groq.ts:40` | `parseJsonResponse` mis-parses trailing brackets (`{...} (see [1])` throws, burns all retries); whitespace-only replies return `{}` as a success and the classifier permanently marks queued segments `unknown`. Depth-aware matching + treat unusable parses as failure. |
| 10 | `src/main/llm/groq.ts:18` | `NON_CHAT_MODEL_RE` substring-matches `distil`/`allam`, silently swapping user-configured valid models (allam-2-7b, deepseek-r1-distill-llama-70b) for the default. Anchor to known non-chat IDs only. |
| 11 | `src/capture/captureManager.ts:230` | Lock/UAC skip compares the lowercased app name against `consent`/`logonui`/`lockapp`, but the primary provider returns FileDescription ("Consent UI for administrative applications") — never matches. Works today only because active-win falls back to PowerShell. Match on `owner.path` basename instead. |
| 12 | `src/main/logger.ts:22` | Errors are logged without stack traces after the logger change — failures in DB/OCR can't be located from `pet-app.log`. Append `meta.stack` for Error metas. |
| 13 | `src/tests/database.test.ts:121` | The cache-invalidation test never verifies wipe invalidation (calls `wipeAllUserData()` directly, invalidation lives in the IPC handler). Move invalidation into `wipeAllUserData()` or assert caches after a direct wipe. |

## 🧹 Housekeeping

- `better-sqlite3` is still a dependency but nothing imports it (the sql.js fallback path was kept) — remove or adopt.
- `sql.js` + its `asarUnpack` entry remain and are the live DB path; fine, but if the better-sqlite3 path is ever adopted, both go.
- The two unreviewed commits (`e7e0d6e` schema v2 migration, `5f786ac` rename) need a review pass, especially the migration's interaction with bugs #1/#2.

---

## Suggested order for tomorrow

1. **#2 + #4** — user-trust/privacy issues in a privacy-first product
2. **#1 + #3** — data loss + silent OCR failure
3. **#5** — timezone correctness (every user west of UTC hits this daily)
4. #6-#13 — pick off with the migration review of `e7e0d6e`
