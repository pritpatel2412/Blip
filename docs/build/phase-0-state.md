# Phase 0: State Check & v1.0.7 Empirical Baseline

**Branch:** `feat/v1.0.8`  
**Base Commit (`main` / `v1.0.7`):** `d662ae40` (clean working tree; GitHub Release `v1.0.7` published via CI run `48813200722`)  
**Schema Version:** `2`  
**Power State During Measurements:** `PowerLineStatus = Online` (AC power, 95%–99% battery)  
**Machine:** 13th Gen Intel Core i5-1335U (12 logical cores), 15.7 GB RAM, Windows 11, integrated graphics

---

## 1. What Was Still Unverified From v1.0.7 (Before This Check)

Per [docs/RELEASE_CHECKLIST_1.0.7.md](file:///D:/Pet-v108/docs/RELEASE_CHECKLIST_1.0.7.md):
- **A/B 5×3m alternating run on AC power:** Earlier checklist runs ran on battery (`PowerLineStatus=Offline`), so clean AC numbers against `v1.0.7` final `d662ae40` were missing.
- **Post-BEL-fix 30-minute soak (`1800s`):** Earlier `docs/build/logs/perf-v1.0.7-soak.json` was captured on `f02d5361` (v1.0.6 version string, pre-BEL/C0 sanitization fix in `5e10628e`), showing `17,714 ms` OCR p95 and `+63.31 MB/hr` working-set growth.
- **Chrome fail-closed UIA skip rate:** Added in `5e10628e`, the 200 ms / 40-node UIA cap fail-closed behavior had unit tests (`src/tests/capture.test.ts`), but zero multi-tab field telemetry showing how often normal browsing hits it.
- **Interactive second-user / clean-VM NSIS GUI install:** Remains `BLOCKED` on this host (`WindowsSandbox.exe`, VirtualBox, VMware, and Hyper-V Windows VMs are absent; active user `PRIT\pritp` holds an installed live desktop profile). Unpacked clean-profile launch and payload overlay upgrade were verified earlier (`exit code 0`).
- **`npm run lint` (`eslint`):** Not configured in `package.json`.

---

## 2. v1.0.7 3-Run Baseline on AC Power (`d662ae40`)

Measured with unmodified `D:\Pet-seo` (`main` @ `d662ae40`, native Electron-ABI `better_sqlite3.node`, `PowerLineStatus=Online`, 3 runs × 36s idle & busy) -> saved to [docs/build/logs/perf-baseline-v1.0.7.json](file:///D:/Pet-v108/docs/build/logs/perf-baseline-v1.0.7.json):

| Metric | Budget | v1.0.7 Median (`perf-baseline-v1.0.7.json`) | Notes |
| --- | ---: | ---: | --- |
| Idle CPU avg | `< 3.0%` | **`2.23%`** | Run range `2.19%`–`2.56%` |
| Idle RAM avg | `< 400 MB` | **`306.2 MB`** | Run range `303.8`–`362.4 MB` |
| Idle Cold Start Overlay | — | **`808 ms`** | Run range `429`–`1266 ms` |
| Busy CPU avg | `< 3.0%` | **`2.27%`** | Run range `1.45%`–`2.50%` |
| Busy RAM avg | `< 400 MB` | **`310.7 MB`** | Run range `302.9`–`313.2 MB` |
| Busy Cold Start Overlay | — | **`300 ms`** | Run range `294`–`323 ms` |
| Animation FPS | `~60 fps` | **`60.7 fps`** | Runs: `60.7`, `60.7`, `43` (median `60.7`) |

---

## 3. Post-Fix 30-Minute Soak (`1800s` on `d662ae40`, AC Power)

Measured on unmodified `D:\Pet-seo` (`main` @ `d662ae40`) via `scripts/perf-v105-baseline.mjs --soak` (`119` samples, `50` seeded user rules, `captureIntervalSec=5`, `ocrMinIntervalSec=30`, `BLIP_PERF_FAKE_ACTIVITY=1`) -> [docs/build/logs/perf-v1.0.7-post-fix-soak.json](file:///D:/Pet-v108/docs/build/logs/perf-v1.0.7-post-fix-soak.json) and [docs/build/logs/phase0-soak-ocr-engines.json](file:///D:/Pet-v108/docs/build/logs/phase0-soak-ocr-engines.json):

| Metric | Pre-BEL Soak (`f02d5361`) | Post-Fix v1.0.7 Soak (`d662ae40`) | Result |
| --- | ---: | ---: | --- |
| CPU avg / p50 / p95 / max | `2.64%` / `2.30%` / `4.52%` / `12.71%` | **`1.96%` / `1.87%` / `3.04%` / `3.38%`** | Improved `-25.8%` avg CPU |
| RAM start / avg / end / peak | `315.9` / `371.4` / `393.8` / `434.0 MB` | **`314.6` / `298.3` / `302.1` / `367.7 MB`** | Peak stayed `< 370 MB` (`-66.3 MB`) |
| RAM growth / hour | `+63.31 MB/hr` | **`+3.22 MB/hr`** | Virtually flat across 30 min |
| Cold Start Overlay | `364 ms` | **`256 ms`** | Improved |
| Tick Total p50 / p95 | `2 ms` / `4 ms` | **`2 ms` / `4 ms`** | Within `< 5 ms` budget |
| OCR p50 / p95 | `571 ms` / `17,714 ms` | **`297 ms` / `371 ms`** | **47x lower p95** after BEL fix |
| OCR Engine Breakdown | Mixed / Tesseract fallbacks | **`39 / 39` WinRT (`27 winrt-win`, `12 winrt-win-empty`), `0` Tesseract, `0` errors** | 100% Native WinRT OCR |

**Root-cause confirmation:** Fixing C0 control-char (`\u0007` BEL) truncation in `PS_DAEMON_SCRIPT` (`5e10628e`) completely eliminated silent WinRT queue stalls and WASM Tesseract fallbacks over a continuous 30-minute run, reducing OCR p95 from `17.7 s` to `371 ms` and RAM drift from `+63.3 MB/hr` to `+3.22 MB/hr`.

---

## 4. Chrome Multi-Tab Fail-Closed UIA Skip Rate (`15.5 minutes` on `feat/v1.0.8`)

Added lightweight telemetry (`uiaOutcome` on `WindowInfo`, `perfEvent('chrome-uia', 0, ...)` in `src/capture/captureManager.ts` + `src/capture/activeWin.ts`, zero behavioral changes) and ran **15.5 minutes (`935 s`)** against a live Chrome window with **15 deep-DOM tabs open** plus periodic fresh Chrome popup HWNDs (`docs/build/logs/phase0-chrome-uia-skip.json`):

- **Total browser ticks observed (`chrome.exe`):** `83`
- **Outcomes:** `chrome:cached-ok = 77`, `chrome:ok = 6`, `fail-closed-* = 0`
- **Fail-closed UIA skip rate:** **`0.00%` (`0 / 83`)** (strictly below the `2%` threshold)

### Findings & Things That Look Wrong (Do Not Change Until Phase 5)
1. **Why 0% skipped in normal browsing:** `WinBlipPrivacy.IsPrivateBrowserWindow` skips `ControlType.Document` children (`if (ct == ControlType.Document) continue`), so its BFS inspects only browser chrome (tabs/toolbar/buttons), finishing cleanly within `200 ms` / `40` nodes even with 15 tabs open.
2. **Existing `_cache` lifetime in `WinBlipPrivacy` has zero TTL (`activeWin.ts` lines 78–87 & 162–166):** Successful non-private checks (`_cache[hwnd] = false`) are currently cached **indefinitely** per window handle until `64` distinct handles accumulate (which is why `77 / 83` Chrome ticks returned `cached-ok`). If a single `HWND` somehow transitioned or wrapped a private session in place (unlikely on standard Chrome Incognito which opens a separate `HWND`, possible on custom wrappers), it would stay cached as `"not private"` until cleared. **Recommendation (post-Phase 0):** add a bounded **60 s TTL** on `_cache[hwnd]` entries so fresh scans re-verify periodically while keeping steady-state overhead negligible.
3. **`CaptureManager.tick` idle Run 2 `tick-window-read` p95 spike (`5,268 ms` in `perf-baseline-v1.0.7.json` Run 2):** One cold tick on Run 2 hit PowerShell `queryPsHelper` initialization latency (`2500 ms` cap + transition wait). Also note `logger` printed repeated `[WARN] [DB] Electron-ABI build present...` in `npm test` stdout/stderr (cosmetic noise).
4. **`CaptureManager.stop()` UIA summary line did not reach `blip-app.log` during `BLIP_PERF_AUTO_QUIT_MIN` exit (`logSummary: []`):** Auto-quit calls `app.exit(0)` / `before-quit` after `flushPerf()`, while `events.csv` `chrome-uia` captured all 83 ticks reliably.
5. **Renderer URL check (`src/renderer/**`):** `0` Google Fonts or external CDN requests exist in current renderer HTML/TS/CSS.
