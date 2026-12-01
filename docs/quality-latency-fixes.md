# PET Desktop Companion — Quality & Latency Improvement Report

> Date: 2026-12-01 · Branch: `main`
> Scope: full codebase review (`src/`, config, packaging)
> Sections: 🔴 Latency/CPU fixes (highest impact first) · 🟡 Quality fixes · Suggested implementation order

---

## 🔴 Latency & CPU Fixes

### 1. sql.js rewrites the entire database to disk every ~5 seconds

**Problem**

Every capture tick (5 s) UPDATEs the current segment (`captureManager.ts:275-279`), which calls `scheduleSave()` in the sql.js adapter. One second later, `persist()` serializes the **entire database** with `db.export()` and writes it with `fs.writeFileSync` — synchronously, on the main process (`src/db/database.ts:26-49`).

As the `segments` table grows (a full day ≈ thousands of rows), this becomes megabytes of write amplification per second → main-process jank, disk churn, SSD wear, and contention with OCR/LLM work.

Additionally, the `better-sqlite3` path is effectively **dead in production**: it only activates when a locally-built `build/Release/better_sqlite3.node` exists (`database.ts:167-181`), which won't match Electron's ABI in a packaged app. Every user runs the slow sql.js path.

**Solution (preferred): make `better-sqlite3` the production path**

`better-sqlite3` is already a dependency and the code already sets `journal_mode = WAL` for it. The only missing piece is an Electron-ABI rebuild (`@electron/rebuild` is already a devDependency):

```jsonc
// package.json
"scripts": {
  "rebuild": "electron-rebuild -f -w better-sqlite3",
  "build": "npm run build:renderer && npm run build:electron && npm run rebuild",
  "dist": "npm run build && electron-builder --win"
}
```

Then:
- Delete `SqlJsAdapter` (`database.ts:15-109`), `resolveSqlJsWasm` (`database.ts:146-158`), and the fallback branch in `initDatabase`.
- Remove `sql.js`, `@types/sql.js` from dependencies.
- Remove `"node_modules/sql.js/dist/*.wasm"` from `asarUnpack` (`package.json:29`).
- Add `better-sqlite3` to `asarUnpack` instead: `"node_modules/better-sqlite3/**/*"`.

Zero write amplification, WAL durability, and much faster queries everywhere.

**Solution (fallback, if staying with sql.js)**

- Debounce: persist at most every 30–60 s, not 1 s (`database.ts:30-32`).
- Write asynchronously and atomically: `fs.promises.writeFile(tmpPath)` + `fs.renameSync` — removes main-process blocking and prevents DB corruption on crash.
- Skip the extra `SELECT last_insert_rowid() AS id, changes() AS changes` exec inside `run()` (`database.ts:64`) — use `db.getRowsModified()` instead.

---

### 2. OCR worker is created and terminated on every OCR run

**Problem**

`runOcr()` calls `createWorker('eng', 1)` and then `worker.terminate()` after every single job (`src/capture/ocrWorker.ts:26-50`). Each `createWorker` re-loads the Tesseract WASM runtime and the English traineddata — hundreds of ms to seconds of startup latency plus a CPU spike, repeated every 30 s forever.

**Solution: persistent singleton worker with idle-timeout teardown**

```ts
// src/capture/ocrWorker.ts
let ocrWorker: Worker | null = null;
let workerIdleTimer: NodeJS.Timeout | null = null;
const WORKER_IDLE_TIMEOUT_MS = 15 * 60 * 1000; // keep RAM bounded when unused

async function getWorker(): Promise<Worker> {
  if (!ocrWorker) {
    ocrWorker = await createWorker('eng', 1, {
      ...(tessCachePath ? { cachePath: tessCachePath } : {}),
      logger: () => {}
    });
  }
  if (workerIdleTimer) {
    clearTimeout(workerIdleTimer);
    workerIdleTimer = null;
  }
  return ocrWorker;
}

function armIdleTimeout() {
  workerIdleTimer = setTimeout(() => terminateOcr(), WORKER_IDLE_TIMEOUT_MS);
  if (workerIdleTimer.unref) workerIdleTimer.unref();
}

export async function runOcr(imageBuffer: Buffer, minIntervalSec: number = 30): Promise<string> {
  const now = Date.now();
  if (now - lastOcrTime < minIntervalSec * 1000) return '';

  lastOcrTime = now;
  try {
    const worker = await getWorker();
    const ret = await worker.recognize(imageBuffer);
    armIdleTimeout();
    return ret.data.text?.replace(/\s+/g, ' ').trim().slice(0, 1500) || '';
  } catch (err) {
    console.warn('[OCR] Recognition error:', err);
    return '';
  }
}

export async function terminateOcr(): Promise<void> {
  if (workerIdleTimer) { clearTimeout(workerIdleTimer); workerIdleTimer = null; }
  if (ocrWorker) {
    try { await ocrWorker.terminate(); } catch { /* ignore */ }
    ocrWorker = null;
  }
}
```

This keeps your <400 MB RAM goal (worker unloads after 15 min idle) while eliminating the repeated load cost.

---

### 3. OCR input is the full 1280 px screen

**Problem**

The screenshot thumbnail is captured at `1280 × 1280` (`captureManager.ts:139-141`) and the whole frame is fed to Tesseract (`ocrWorker.ts:31`). OCR time scales with pixel count.

**Solution: downscale before OCR**

```ts
// src/capture/captureManager.ts — takeScreenshotThumbnail()
thumbnailSize: { width: 900, height: 900 } // OCR accuracy is fine at this size
```

Optionally crop to the active window's rect (already available from the PowerShell helper in `activeWin.ts`) before OCR. Either change typically halves OCR CPU time.

---

### 4. OCR blocks segment recording (serial capture tick)

**Problem**

`tick()` awaits screenshot + OCR before calling `recordActiveSegment` (`captureManager.ts:210-234`). A slow OCR run delays the entire loop and the pet's reaction to a window switch.

**Solution: record immediately, patch the snippet asynchronously**

```ts
// src/capture/captureManager.ts — inside tick()
// 1. Record the segment right away (quickClassify is sync)
this.recordActiveSegment(appName, windowTitle, windowUrl, '', now, idleSeconds, this.lastIsFullscreen);

// 2. Run OCR in the background and patch the current segment when done
if (shouldScreenshot && !settings.titlesOnlyMode) {
  void (async () => {
    const imageBuffer = await this.takeScreenshotThumbnail();
    if (!imageBuffer) return;
    const snippet = await runOcr(imageBuffer, settings.ocrMinIntervalSec || 30);
    if (snippet && this.currentSegment && !this.currentSegment.ocr_snippet) {
      this.currentSegment.ocr_snippet = snippet;
      this.updateDbSegment(this.currentSegment);
    }
  })();
}
```

The merge path (`captureManager.ts:276-278`) already handles late snippets.

---

### 5. Redundant DB reads + JSON parsing on every tick

**Problem**

Per 5 s tick, the app performs:
- `getSettings()` → DB read + `JSON.parse` of the settings blob — called from `captureManager.ts:162`, `goalManager.ts:183`, `petStateMachine.ts:330` (multiple times per tick).
- `checkSegmentDrift` → `isSegmentOnGoal` → `getActiveOnGoalTargets` → `getTodayGoals()` (`goalManager.ts:94-114`) — one DB query + two `JSON.parse` calls, every tick.
- `petStateMachine.getProfile()` (`petStateMachine.ts:62-82`) — 1–2 DB queries on **every** `emitChange()` (which fires every tick).

**Solution: in-memory caches with explicit invalidation**

```ts
// src/db/settings.ts
let settingsCache: AppSettings | null = null;

export function getSettings(): AppSettings {
  if (settingsCache) return settingsCache;
  // ...existing DB read logic, then:
  settingsCache = merged;
  return merged;
}

export function saveSettings(partial: Partial<AppSettings>): AppSettings {
  // ...existing logic...
  settingsCache = updated; // invalidate/refresh on write
  return updated;
}
```

```ts
// src/goals/goalManager.ts
private todayGoalsCache: { date: string; goals: Goal[] } | null = null;

public getTodayGoals(): Goal[] {
  const today = this.getTodayString();
  if (this.todayGoalsCache?.date === today) return this.todayGoalsCache.goals;
  // ...existing query...
  this.todayGoalsCache = { date: today, goals };
  return goals;
}
// Invalidate cache inside addGoal(), toggleGoalDone(), deleteGoal()
```

```ts
// src/pet/petStateMachine.ts
private cachedProfile: PetProfile | null = null;

public getProfile(): PetProfile {
  if (this.cachedProfile) return this.cachedProfile;
  // ...existing query...
  this.cachedProfile = profile;
  return profile;
}

public updateProfile(partial: Partial<PetProfile>) {
  // ...existing DB update...
  this.cachedProfile = updated; // refresh cache
}
```

This removes ~5–10 DB + JSON operations per tick.

---

### 6. Tray context menu rebuilt every 5 seconds

**Problem**

`petStateMachine.subscribe(() => updateTrayMenu())` (`main/index.ts:305-306`) fires on every `emitChange` — which happens on every capture tick. `Menu.buildFromTemplate` runs every 5 s for a menu that is usually invisible.

**Solution: rebuild only when displayed values change**

```ts
// src/main/index.ts
let lastTrayKey = '';

function updateTrayMenu() {
  if (!tray) return;
  const isPaused = captureManager.getIsPaused();
  const profile = petStateMachine.getProfile();
  const state = petStateMachine.getState();
  const key = `${isPaused}|${profile.name}|${profile.mood}|${profile.level}|${state}`;
  if (key === lastTrayKey) return; // nothing visible changed — skip rebuild
  lastTrayKey = key;
  // ...existing menu build...
}
```

---

### 7. IPC broadcasts to all windows on every tick

**Problem**

`broadcast()` (`handlers.ts:38-45`) sends segment + pet-state updates to **every** window every 5 s. The dashboard additionally polls `getTodayTimeline` every 5 s (`DashboardApp.tsx:105`), so it receives the same data twice and re-renders on each push.

**Solution: targeted, throttled delivery**

- Keep a reference to the overlay window (already available via the `getOverlayWindow` callback) and send `capture:segmentUpdated` only to it.
- Send `pet:stateChanged` to the overlay always; to the dashboard at most every 30–60 s (dashboard already polls at 5 s).
- Or simplest: send segment/pet updates only to the overlay, and let the dashboard rely on its own polling.

---

### 8. Nudge rephrase request keeps running after its timeout

**Problem**

`triggerNudge` wraps the LLM call in `Promise.race` with a 3 s timeout (`petStateMachine.ts:359-385`), but the underlying fetch is never aborted — the request keeps running in the background, wasting tokens and bandwidth on every nudge.

**Solution: use the provider's built-in abort timeout**

`GroqProvider.chatJSON` already wires `timeoutMs` to an `AbortController` (`groq.ts:143-156`). Delete the race wrapper:

```ts
// src/pet/petStateMachine.ts — triggerNudge()
try {
  const res = await llmManager.chatJSON([...messages], null, {
    timeoutMs: 3000,
    payloadType: 'nudge'
  });
  if (res && typeof res.nudge === 'string' && res.nudge.trim()) {
    nudgeMessage = res.nudge.trim();
  }
} catch {
  nudgeMessage = template; // timeout/offline → template fallback
}
```

---

### 9. Renderer polish (latency-perceived)

**9a. Overlay window timers are throttled by Chromium**

The overlay is always unfocused → Chromium throttles renderer timers, making squash/bubble/pulse animations laggy.

**Fix** — add `backgroundThrottling: false` to the overlay's `webPreferences` (`main/index.ts:185-190`):

```ts
webPreferences: {
  preload: path.join(__dirname, 'preload.js'),
  nodeIntegration: false,
  contextIsolation: true,
  sandbox: false,
  backgroundThrottling: false
}
```

**9b. Drag IPC fires on every pointermove**

`PetOverlay.tsx:139-141` sends `moveOverlayBy` IPC per mouse-move event. Coalesce with `requestAnimationFrame` and send the accumulated delta once per frame.

**9c. Sprites are fetched on first state change**

`PetOverlay.tsx:192` swaps `img src` per state; the first switch to any pose incurs a disk/network fetch. Preload all 8 poses of the active pet on mount:

```ts
useEffect(() => {
  const states: PetState[] = ['idle', 'alert', 'celebrate', 'distracted', 'focused', 'sleeping', 'sleepy', 'thinking'];
  for (const s of states) {
    const img = new Image();
    img.src = `./assets/pets/${petId}/${s}.png`;
  }
}, [petId]);
```

---

## 🟡 Quality Fixes

### 10. Line-ending churn (no `.gitattributes`)

**Problem** — git warns `LF will be replaced by CRLF` and the working tree shows a 1353-line "change" in `DashboardApp.tsx` that is mostly EOL noise. This pollutes diffs and risks merge conflicts.

**Fix** — add `.gitattributes` at repo root:

```
* text=auto eol=lf
*.png binary
*.wasm binary
```

Then run `git add --renormalize .` once and commit.

### 11. Tests run against stale compiled output

**Problem** — `npm test` runs `node --test dist-electron/tests/*.test.js`, i.e. whatever was last compiled, not the current sources in `src/tests/`.

**Fix** — make the test script build first (or run TS directly):

```jsonc
// package.json
"test": "npm run build:electron && node --test dist-electron/tests/*.test.js"
```

### 12. Dual DB adapters = untested production path

**Problem** — `BetterSqliteAdapter` (`database.ts:111-140`) is never used in production and never exercised by tests; `SqlJsAdapter` is never touched by tests either. Two code paths, zero test coverage of the shipped one.

**Fix** — resolves automatically with fix #1: keep only `better-sqlite3`, delete the sql.js adapter, and add a small DB integration test (`src/tests/database.test.ts`) covering init/migrations/persist/wipe.

### 13. `any` types across the IPC surface

**Problem** — `preload.ts` (`partial: any`, `callback: (data: any)`), `handlers.ts`, and the DB adapter lose type safety on every boundary.

**Fix** — use the existing types in `src/shared/types.ts`:

```ts
// src/main/preload.ts
import { PetProfile, AppSettings, ActivitySegment, ... } from '../shared/types';

const api = {
  updatePetProfile: (partial: Partial<PetProfile>) => ipcRenderer.invoke('pet:updateProfile', partial),
  onPetStateChange: (callback: (data: PetChangePayload) => void) => { ... },
  onSegmentUpdate: (callback: (segment: ActivitySegment) => void) => { ... },
  saveSettings: (partial: Partial<AppSettings>) => ipcRenderer.invoke('settings:save', partial),
  ...
};
```

Also declare `window.electronAPI` in `electron.d.ts` with this exact shape so the renderer is typed too.

### 14. Inconsistent logging

**Problem** — `logger` (`src/main/logger.ts`) is used only in `main/index.ts`; everything else uses bare `console.log/warn/error`, so diagnostics never reach the log file.

**Fix** — route all modules through the logger (add `debug` level), e.g. `logger.warn('[Capture] Screenshot capture failed:', err)` instead of `console.warn(...)`.

### 15. Swallowed errors hide failures

**Problem** — dozens of empty `catch {}` blocks (`database.ts`, `captureManager.ts:151-154`, `classifier.ts:191-193`, …). Failures in screenshots/OCR/DB writes are completely invisible.

**Fix** — add debug-level logging inside each catch:

```ts
catch (err) {
  logger.debug('[Capture] Screenshot capture failed:', err);
  return null;
}
```

### 16. `sandbox: false` on both windows

**Problem** — `main/index.ts:189, 227` disable the Chromium sandbox although the preload only uses `contextBridge` + `ipcRenderer`.

**Fix** — set `sandbox: true` on both windows (the preload uses inline channel literals specifically to support this, per its own comment), then verify the overlay/dashboard still function.

### 17. Google Fonts CDN in the privacy-first app

**Problem** — `index.html:7-12` loads Inter from `fonts.googleapis.com`: a startup network request to Google in a privacy-first app, plus a janky fallback offline.

**Fix** — self-host the Inter woff2 files under `src/renderer/public/fonts/` and use a local `@font-face`, or drop the custom font entirely.

### 18. Per-call lowercase/trim in hot paths

**Problem** — `isBlocklisted` (`captureManager.ts:125-134`) and `classifyByRule` (`classifier.ts:146-170`) lowercase patterns on every call, on every tick.

**Fix** — precompute lowercased patterns once when settings/rules load, then do plain `includes` checks.

### 19. Packaging cleanups

- Move `@types/sql.js` from `dependencies` to `devDependencies` (`package.json:47`) — moot if fix #1 removes sql.js.
- Consider raising `--max-old-space-size` from 192 to 256 MB (`main/index.ts:17`); the main process holds 1280 px screenshot buffers and (today) a full-DB export in memory.
- Keep `!dist-electron/tests/**` out of the packaged app (already done, `package.json:24`).

---

## Suggested Implementation Order

| # | Fix | Impact | Risk |
|---|-----|--------|------|
| 1 | better-sqlite3 as production DB (+ rebuild script) | Very high (CPU, disk, latency) | Medium — verify packaged app launches |
| 2 | Persistent OCR worker | Very high (latency) | Low |
| 3 | Downscale OCR input | High | Low |
| 4 | Async OCR, non-blocking tick | High | Low |
| 5 | Per-tick caches (settings/goals/profile) | High | Low |
| 6 | Tray-menu rebuild guard | Medium | None |
| 7 | Targeted IPC broadcasts | Medium | Low |
| 8 | Abort nudge requests properly | Medium (tokens/cost) | None |
| 9 | Renderer: backgroundThrottling, sprite preload, rAF drag | Medium | None |
| 10 | `.gitattributes` + test-script fix | Cheap, immediate | None |
| 11–19 | Type safety, logging, sandbox, fonts, cleanups | Cumulative quality | Low |

Recommended sequence: **10 → 1 → 2+3+4 (OCR bundle) → 5+6+7+8 (tick hygiene bundle) → 9 → remaining quality items.**
