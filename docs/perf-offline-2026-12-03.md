# Performance & Offline Report — 2026-12-03

Measured, fixed, and verified: DB engine, dashboard poll cost, offline OCR, offline LLM paths, and a blocking finding about Smart App Control on this dev laptop.

## 1. Measured baseline (before)

| Metric | Old state |
|---|---|
| DB engine | sql.js (WASM) — full-DB export every 45s |
| Realistic export (20k rows, 1500-char OCR snippets) | **39.6 MB written, ~60ms+ sync pause, every 45s, growing all day** |
| Inserts (20k segments) | ~2.1s (sql.js) |
| Full-day focus scan | ~108ms |
| First-run OCR | required CDN download (fails offline) |
| Dashboard poll (every 5s while open) | 3 full-day segment scans + aggregation, recomputed every poll |

## 2. Changes

### 2a. better-sqlite3 is now the primary DB engine (sql.js kept as safe fallback)
- `src/db/database.ts` — new `BetterSqliteEngine` (WAL, statement-level commits). No more full-DB exports.
- Engine selection is crash-proof: loading a wrong-ABI `.node` **hard-crashes Electron** (no JS exception), so the loader checks a stamped `abi.txt` marker before requiring, and falls back to sql.js otherwise.
- `scripts/native-db.js` — compiles better-sqlite3 for the local Electron with `--force_build=1` (better-sqlite3 v13's binding.gyp skips compiling when a prebuild exists, and v13 needs Node-API 10 which Electron 33 doesn't have — we pin **better-sqlite3@^12**).
- `package.json`: `npm run rebuild` (Electron ABI) / `npm run rebuild:node` (back to plain-Node prebuild); `npm run dist` runs the rebuild before packaging; `npmRebuild: false` (electron-builder's silent-fail rebuild disabled).

Measured after (20k segments): inserts 113ms (**19× faster**), full-day scan 18ms (**6× faster**), timeline query 0.8ms (**7× faster**), export pause **eliminated**.

### 2b. Dashboard poll storm fixed
- `src/ipc/handlers.ts` — `TIMELINE_GET_TODAY` and `SUMMARY_GET_WEEKLY` are cached in main with DB-revision + TTL invalidation (15s / 60s). The dashboard's 5s poll is now near-free.
- Removed a dead `onSegmentUpdate` subscription in the dashboard (segment pushes only go to the overlay).

### 2c. OCR is fully offline on first run
- Bundled `eng.traineddata.gz` (2.9 MB) in `assets/tessdata/`, unpacked from asar (tesseract's worker thread uses raw fs and cannot read inside asar).
- `src/capture/ocrWorker.ts` — seeds the userData tessdata cache at startup and passes a local `langPath`, so the CDN branch is never taken.
- Verified: fresh cache + bundled data recognized "HELLO BLIP OFFLINE 2026" in 469ms with **zero network**; warm cache 71ms. (`scripts/perf/offline-ocr.js`)

### 2d. Offline network hygiene
- `src/main/llm/groq.ts` — startup `listModels` now has an 8s abort timeout (previously hung offline).
- Verified no other runtime network calls: renderer has no CDN fonts (only Groq console links in settings), LLM manager falls back to templates/NullProvider, summaries fall back to local template, classifier batch returns 0 without a key.

## 3. Live packaged-app test (`scripts/perf/drive-app.ps1`)

- Cold start → overlay visible: **1.1–3.9s**
- Steady state: **0.4–0.5% CPU** over 45s; ~384–400 MB across 4 processes (this machine runs the sql.js fallback — native machines will be lighter)
- Screenshot verified: cream cat sprite + speech bubble rendering (PrintWindow capture, pixel-analyzed)
- Drove the app: synthesized **double-click → pet hopped** from (-20,398) to (832,522); synthesized **Ctrl+Alt+P → pause/resume logged** in `blip-app.log`
- Log confirmed: `[OCR] Seeded tessdata cache from bundled eng.traineddata.gz` in the packaged build

## 4. ⚠️ Blocking finding: Smart App Control on this laptop

This dev machine **hard-blocks all unsigned binaries** ("An Application Control policy has blocked this file"):

- The freshly built `release/win-unpacked/Blip.exe` cannot launch at all (no "Run anyway" — SmartScreen is not the issue here, SAC is).
- Unsigned native modules are blocked too: better-sqlite3 and active-win fall back gracefully (the app already had a PowerShell fallback for active-win).
- Signed `electron.exe` runs fine — the packaged app was tested via `electron.exe resources/app.asar`.

Consequences:
- On this laptop the app runs via `npm start` / signed electron.exe with the sql.js engine; on normal machines (no SAC/WDAC) the native engine loads from the packaged app.
- This is the same blocker behind the SignPath/unknown-publisher problem: **an unsigned GitHub release cannot run on SAC-enabled machines at all** — no dialog can bypass it. Only a code-signed (and reputation-bearing) build fixes that.

## 5. Scripts

- `npm run rebuild` / `npm run rebuild:node` — switch better-sqlite3 between Electron and Node ABI
- `node scripts/perf/bench-db.js` — engine head-to-head benchmark
- `node scripts/perf/offline-ocr.js <png>` — offline OCR proof against bundled tessdata
- `scripts/perf/drive-app.ps1` — launch + measure + drive the packaged app
- `scripts/perf/capture-overlay.ps1` — PrintWindow screenshot of the pet overlay
