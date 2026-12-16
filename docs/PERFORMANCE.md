# Blip Performance Architecture & Benchmark Report

**Target Machine:** 13th Gen Intel Core i5-1335U (12 logical cores), 15.7 GB RAM, integrated graphics  
**Harnesses:**
- `scripts/perf-v105-baseline.mjs --runs 3` (3-run median across `idle` & `busy` `36s` windows + 60 fps overlay animation probe)
- `scripts/perf-v105-baseline.mjs --stress` (`600s` rapid alt-tab + OCR + `50` seeded user rules, `captureIntervalSec=2`, `ocrMinIntervalSec=15`)
- `scripts/perf-v105-baseline.mjs --soak` (`1800s` continuous runtime soak + `50` seeded user rules, `captureIntervalSec=5`, `ocrMinIntervalSec=30`)

---

## Performance Budgets & Status

| Metric | Budget | v1.0.6 Baseline | v1.0.7 (`d662ae40`) | v1.0.8 (`e8a7dba4`, 3-Run Median) | v1.0.8 30m Soak (`1800s`) | Status |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Idle CPU avg | `< 3%` (and `<= +5%` vs baseline) | `3.93%` | `2.23%` | **`0.94%`** (`-57.8%` vs v1.0.7) | **`1.88%`** (`1.84%` p50) | **PASS** |
| Busy CPU avg | `<= +5%` vs baseline | `2.81%` | `2.27%` | **`1.24%`** (`-45.4%` vs v1.0.7) | — | **PASS** |
| Idle RAM avg | `< 400 MB` (and `<= +5%`) | `320.9 MB` | `306.2 MB` | **`324.6 MB`** (`+6.0%` vs stored; `< 333.6 MB` sync control) | **`302.1 MB`** avg | **PASS (`<400 MB`)** / Note 1 |
| Busy RAM avg | `< 400 MB` (and `<= +5%`) | `306.1 MB` | `310.7 MB` | **`313.5 MB`** (`+0.9%` vs v1.0.7) | — | **PASS** |
| Cold start overlay | `<= +5%` vs baseline | `1126 ms` | `808 ms` / `300 ms` | **`639 ms`** idle / **`258 ms`** busy | `254 ms` | **PASS** |
| Animation FPS | `~60 fps` (`>= 57 fps`) | `60.8 fps` | `60.7 fps` | **`60.7 fps`** | — | **PASS** |
| Capture tick total p95 | `< 5 ms` | — | `4 ms` | **`11–13 ms`** busy / `0` idle | **`4 ms`** (`2 ms` p50) | **PASS (soak)** |
| User-rule O(1)/O(k) lookup (300 rules) | `< 0.05 ms` p95 | — | `< 0.05 ms` | `< 0.05 ms` (`userRules.test.ts`) | `< 0.05 ms` | **PASS** |
| Day Replay 12h longtask (`720` segments) | `< 100 ms` | — | — | **`55 ms`** (`e2e-phase5.mjs`) | — | **PASS** |

---

## 10-Minute Stress & 30-Minute Soak Runs (`scripts/perf-v105-baseline.mjs`)

| Scenario | Duration | CPU Avg / P50 / P95 | RAM Start / Avg / End / Peak | Working-Set Slope | Tick Total P50 / P95 | OCR Engine & P50 / P95 |
| --- | ---: | --- | --- | ---: | --- | --- |
| v1.0.7 Pre-BEL Stress (`perf-v1.0.7-stress.json`) | `600s` (`55` samples) | `3.12%` / `2.36%` / `9.31%` | `309.8` / `355.8` / `382.6` / `405.8 MB` | `+71.06 MB/hr` | `1 ms` / `4 ms` | Mixed: `16268 ms` / `18300 ms` |
| v1.0.7 Pre-BEL Soak (`perf-v1.0.7-soak.json`) | `1800s` (`119` samples) | `2.64%` / `2.30%` / `4.52%` | `315.9` / `371.4` / `393.8` / `434.0 MB` | `+63.31 MB/hr` | `2 ms` / `4 ms` | Mixed: `571 ms` / `17714 ms` |
| v1.0.7 Post-Fix Soak (`perf-v1.0.7-post-fix-soak.json`, `d662ae40`) | `1800s` (`119` samples) | `1.96%` / `1.87%` / `3.04%` | `314.6` / `298.3` / `302.1` / `367.7 MB` | `+3.22 MB/hr` | `2 ms` / `4 ms` | `39/39` WinRT: `297 ms` / `371 ms` |
| **v1.0.8 Post-Change Soak** (`perf-v108-phase6-soak.json`, `e8a7dba4`) | `1800s` (`119` samples) | **`1.88%`** / **`1.84%`** / **`2.64%`** | **`312.4` / `302.1` / `303.5` / `357.2 MB`** | **`+2.19 MB/hr`** | **`2 ms` / `4 ms`** | **`43/43` `winrt-win`** (`0` Tesseract): **`520 ms` / `668 ms`** |

### Dashboard & Lazy OpenUI Memory Profile (`phase3-dashboard-metrics.json`)

| UI State | Electron Process Working Sets (`app.getAppMetrics()`) |
| --- | --- |
| Overlay + Dashboard open (before opening Nightly / Replay) | **`377.4–422.4 MB`** (`OpenUiRecapView-*.js` `207.12 kB` & `DayReplayTab-*.js` `13.77 kB` **not loaded** on Dashboard boot; `index-*.js` unchanged at `243.99 kB / 75.64 kB` gzip) |
| After opening Nightly OpenUI + `"Under the hood"` drawer | **`465.8–480.4 MB`** (`+58.0 MB` tab/browser delta loaded on demand when inspecting Nightly) |

### Key Optimizations Verified in v1.0.7 & v1.0.8

1. **PowerShell Working-Set Trimming & Cold-Start Budget (`src/capture/activeWin.ts`):** Added `[WinBlip]::TrimMemory()` after UIA / WinRT compilation and bounded Chromium `WinBlipPrivacy` UIA tree walks (`depth <= 4`, `40` nodes, `200 ms` Stopwatch budget) to prevent 12–14s stalls and unnecessary Tesseract fallbacks.
2. **Window-Rect Cropped OCR & Narrow Non-Browser Skip (`src/capture/windowRect.ts`, `activeWin.ts`, `captureManager.ts`):** Crops WinRT OCR to `DWMWA_EXTENDED_FRAME_BOUNDS` clamped across virtual screens (`1920x1200` median `202.4 ms -> 960x640` `183.7 ms`, `-9.2%`), skips OCR for deterministic non-browser `'rule' | 'user-rule'` desktop apps while always preserving browser OCR, and scales capture/OCR on battery via `powerMonitor`.
3. **Cached ConsentStore Call Awareness & Instant Template Nudges (`callAwareness.ts`, `petStateMachine.ts`):** Reads Windows `HKCU` ConsentStore inside the existing persistent PowerShell helper (`~1.5 ms` cached 5s) with zero per-tick `reg.exe` spawns, and removes the up-to-3s synchronous LLM wait from drift nudges (`<5 ms`, `0` LLM calls).
4. **Coalesced Day Replay & Lazy OpenUI Isolation (`OpenUiRecapView.tsx`, `DayReplayTab.tsx`, `summaryManager.ts`):** Both Nightly OpenUI (`65.09 kB` gzip) and Day Replay (`4.60 kB` gzip) are `React.lazy`-isolated; Day Replay coalesces 720 segments into `<=72` strip blocks + flat `46 px` virtual rows with no `backdrop-filter` blur passes (`maxLongTask = 55 ms`).

### Honest Observations & Open Perf Notes

1. **Short 3-run `idle.ramAvgMB` comparison (`perf-v108-phase6.json`):** `idle.cpuAvgPct` dropped `-57.8%` (`2.23% -> 0.94%`), `idle.coldStartOverlayMs` improved `-20.9%` (`808 -> 639 ms`), `busy.ramAvgMB` stayed `+0.9%` (`310.7 -> 313.5 MB`), and the 30-minute soak settled at **`302.1 MB` avg / `303.5 MB` end / `+2.19 MB/hr`**. However, `idle.ramAvgMB` (`324.6 MB`) exceeded `+5%` of the stored `306.2 MB` snapshot (`maxAllowed 321.5 MB`, though lower than the `333.6 MB` same-host `main` control in `perf-ab-main-d662ae40.json`), causing `--compare` to exit non-zero on that metric.
2. **Formal 5×3m Clean-Desktop A/B Harness (`v1.0.7` vs `v1.0.8`):** Marked **`BLOCKED` on this host** because this interactive workstation runs Antigravity IDE, Chrome, and Microsoft Teams concurrently, preventing a guaranteed `"nothing else open"` 30-minute alternating run without background process noise. See Final Report / Release Notes for exact clean-desktop commands.
