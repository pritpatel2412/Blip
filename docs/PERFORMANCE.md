# Blip Performance Architecture & Benchmark Report

**Target Machine:** 13th Gen Intel Core i5-1335U (12 logical cores), 15.7 GB RAM, integrated graphics  
**Harnesses:**
- `scripts/perf-v105-baseline.mjs --runs 3` (3-run median across `idle` & `busy` `36s` windows + 60 fps overlay animation probe)
- `scripts/perf-v105-baseline.mjs --stress` (`600s` rapid alt-tab + OCR + `50` seeded user rules, `captureIntervalSec=2`, `ocrMinIntervalSec=15`)
- `scripts/perf-v105-baseline.mjs --soak` (`1800s` continuous runtime soak + `50` seeded user rules, `captureIntervalSec=5`, `ocrMinIntervalSec=30`)

---

## Performance Budgets & Status

| Metric | Budget | v1.0.6 Baseline | v1.0.7 Phase 5 (3-Run Median) | 30m Soak (`1800s`) | Status |
| --- | --- | ---: | ---: | ---: | --- |
| Idle CPU avg | `< 3%` (and `<= +5%` vs baseline) | `3.93%` | **`2.45%`** (`-37.7%`) | `2.64%` avg (`2.3%` p50) | **PASS** |
| Busy CPU avg | `<= +5%` vs baseline | `2.81%` | **`2.14%`** (`-23.8%`) | — | **PASS** |
| Idle RAM avg | `< 400 MB` (and `<= +5%`) | `320.9 MB` | **`308.4 MB`** (`-3.9%`) | `371.4 MB` avg | **PASS** |
| Busy RAM avg | `< 400 MB` (and `<= +5%`) | `306.1 MB` | **`308.6 MB`** (`+0.8%`) | — | **PASS** |
| Cold start overlay | `<= +5%` vs baseline | `1126 ms` | **`695 ms`** (`-38.3%`) | `364 ms` | **PASS** |
| Animation FPS | `~60 fps` (`>= 57 fps`) | `60.8 fps` | **`61.0 fps`** (`+0.2 fps`) | — | **PASS** |
| Capture tick total p95 | `< 5 ms` | — | `<= 4 ms` | **`4 ms`** (`2 ms` p50) | **PASS** |
| User-rule O(1)/O(k) lookup (300 rules) | `< 0.05 ms` p95 | — | Measured `< 0.05 ms` (`userRules.test.ts`) | `< 0.05 ms` | **PASS** |

---

## 10-Minute Stress & 30-Minute Soak Runs (`scripts/perf-v105-baseline.mjs`)

| Scenario | Duration | CPU Avg / P50 / P95 | RAM Start / Avg / End / Peak | Working-Set Slope | Tick Total P50 / P95 | OCR P50 / P95 |
| --- | ---: | --- | --- | ---: | --- | --- |
| Stress (`perf-v1.0.7-stress.json`) | `600s` (`55` samples) | `3.12%` / `2.36%` / `9.31%` | `309.8` / `355.8` / `382.6` / `405.8 MB` | `+71.06 MB/hr` | `1 ms` / `4 ms` | `16268 ms` / `18300 ms` |
| Soak (`perf-v1.0.7-soak.json`) | `1800s` (`119` samples) | `2.64%` / `2.30%` / `4.52%` | `315.9` / `371.4` / `393.8` / `434.0 MB` | `+63.31 MB/hr` | `2 ms` / `4 ms` | `571 ms` / `17714 ms` |

### Key Optimizations Verified in v1.0.7

1. **PowerShell Working-Set Trimming & Cold-Start Budget (`src/capture/activeWin.ts`):** Added `[WinBlip]::TrimMemory()` after UIA / WinRT compilation and bounded Chromium `WinBlipPrivacy` UIA tree walks (`depth <= 4`, `40` nodes, `200 ms` Stopwatch budget) to prevent 12–14s stalls and unnecessary Tesseract fallbacks.
2. **Private-Skip Fast Path (`src/capture/activeWin.ts`, `src/capture/captureManager.ts`):** Private/minimized skips return explicit `skipped: true` rather than falling through to `desktopCapturer` + WASM OCR.
3. **O(1)/O(k) Rule Index + 30s Batched Hits (`src/main/learn/userRuleIndex.ts`, `learnStore.ts`):** Zero per-tick DB writes for hit counters; hits flush every `30s` and on `will-quit`.
4. **Lazy Dashboard Chunks (`src/renderer/DashboardApp.tsx`, `SettingsView.tsx`):** `BlipLearnsSettingsCard`, `RuleCorrectionModal`, `MyCorrectionsPanel`, `OcrDenylistPanel`, and `LearnedSummaryCard` are code-split out of `index-*.js` and the overlay bundle.

### Honest Observations & Open Perf Notes

- Under synthetic `BLIP_PERF_FAKE_ACTIVITY=1` 30-minute continuous cycling with OCR active, working-set RAM rose gradually (`315.9 -> 393.8 MB`, `+63.31 MB/hr`, peak `434 MB`) and `ocr` p95 hit `17.7s` when specific foreground/desktop windows fell back from WinRT `OCR_WIN` to `desktopCapturer` (`runOcr` stays asynchronous off-tick, keeping `tick-total` p95 at `4 ms`).
- `v1.0.7` introduces zero new polling timers and stays at `<= 2.64%` average CPU across both idle and 30-minute soak runs.
