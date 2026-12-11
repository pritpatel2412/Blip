# Blip v1.0.7 Release Candidate Checklist

**Version:** `1.0.7`  
**Branch:** `feat/v1.0.7-blip-learns`  
**Base:** `main` (`v1.0.6` @ `54f85abc`)  

## Pre-Release Verification Fixes (`src/capture/activeWin.ts`)

- [x] Chrome 200 ms / 40-node UIA privacy traversal cap fails closed (`true`, treated as private -> skip screenshot/OCR/logging) when `maxMs`, `maxNodes`, or UIA `FromHandle` errors hit, with 15 s fail-closed cooldown rather than caching `false`; proven by `src/tests/capture.test.ts` (`timeCap`, `nodeCap`, `uiaError`, `cachedCooldown`, `CaptureManager.shouldSkipWindow`)
- [x] WinRT OCR PowerShell JSON parser (`parsePsDaemonLine` + `PS_DAEMON_SCRIPT` regex sanitizer + UTF-8 `[Console]::OutputEncoding`) strips C0 control characters (`[\x00-\x1f\x7f]`, such as `\u0007` BEL emitted by WinRT OCR on screen icons) without resetting `Console.In`, eliminating silent 12 s queue stalls and accidental Tesseract fallback

## Automated Verification Gates

- [x] `npm run typecheck` (`tsc --noEmit && tsc -p tsconfig.electron.json --noEmit`) — zero errors
- [x] `npm run build` (`vite build` + `tsc -p tsconfig.electron.json`) — all learn UI panels & cards lazy-loaded cleanly out of entry chunk
- [x] `npm test` — `93` / `93` tests across `20` suites (`0` failed, `0` skipped), including fail-closed UIA & control-char JSON proof tests
- [x] `scripts/replay-harness.mjs --mode toggles-off --compare-golden docs/build/logs/golden-v1.0.6/replay-golden.json` — byte-identical to `v1.0.6`
- [x] `scripts/replay-harness.mjs --mode learn` — false nudges cut (`coder-loop 1->0`, `writer-research 1->0`, `away-20-min 1->0`), `student-lecture` (`1 -> 1`, `294 -> 279` distractedTicks until user teaches `On-goal`), `real-drift-alt-tabber` (`1180s -> 700s`), `v1.0.6` focus minutes & focus scores exact
- [x] `npm run e2e` (`Year in Blips`) & `npm run e2e:learn` (Phases 2–5 overlay focus, corrections, undo, goal templates, idle/smoothing settings, teach-me Skip snooze, OCR denylist, learned card, restart persistence)
- [x] `scripts/perf-v105-baseline.mjs --runs 3 --compare docs/build/logs/perf-baseline-v1.0.6.json` (`<= +5%` regression budget) — historical Phase 6 gate (`commit 0b8e16a3`); 5x 3m alternating A/B test on AC power pending host AC plug-in / clean desktop (`PowerLineStatus=Offline` observed)
- [x] `scripts/perf-v105-baseline.mjs --stress` (`600s`) and `--soak` (`1800s`) documented verbatim in `docs/PERFORMANCE.md`

## Packaging, Clean Install & Upgrade Checks

- [x] `npm run dist` produces `release/Blip-Setup-1.0.7.exe` (`139,750,886` bytes vs `139,726,265` bytes for `Blip-Setup-1.0.6.exe`), `.blockmap`, `latest.yml` (verified SHA-512 & byte size match), and `release/win-unpacked/Blip.exe`
- [x] Extracted NSIS payload check (`7za` from `Blip-Setup-1.0.7.exe`): verified `resources/app.asar` excludes `dist-electron/tests/**` and `e2e-blip-learns`, and `app.asar.unpacked` includes Electron-ABI `better_sqlite3.node` (`tessdata` fallback not present in worktree checkout)
- [x] Fresh clean-profile launch (`Blip-Setup-1.0.7.exe` extracted payload via `BLIP_USER_DATA_DIR` temp profile) starts and initializes `blip.db` (`schema_version = 2`) with exit code `0`
- [x] `v1.0.6 -> v1.0.7` payload overlay upgrade (`Blip-Setup-1.0.6.exe` extracted & seeded -> overwritten with `Blip-Setup-1.0.7.exe` payload -> relaunched on same `userData`) preserves `segments`, `goals`, `daily_summaries`, `pet`, and `schema_version = 2` with exit code `0`
- [ ] Second Windows user account / VM interactive NSIS GUI installer execution (`Blip-Setup-1.0.7.exe` wizard, Start Menu/Desktop shortcuts, HKCU Uninstall key upgrade over interactive `Blip-Setup-1.0.6.exe` install): **BLOCKED on this host** — `WindowsSandbox.exe`, VirtualBox (`VBoxManage.exe`), VMware (`vmrun.exe`), and Hyper-V Windows VMs are absent (`wsl` only contains stopped Linux distros `Ubuntu` and `docker-desktop`); local `CodexSandboxOffline`/`CodexSandboxOnline` are password-protected system accounts (`Administrator`/`Guest`/`DefaultAccount`/`WDAGUtilityAccount` disabled); active user `PRIT\pritp` holds an existing live `Blip 1.0.6` install (`C:\Users\pritp\AppData\Local\Programs\Blip` + HKCU Uninstall entry) that must not be overwritten before release. **Run interactive fresh + `1.0.6 -> 1.0.7` NSIS GUI installer upgrade inside a clean Windows VM or secondary test user account before tagging/releasing.**
- [ ] `eslint` (`npm run lint`): skipped — `eslint` is not configured in `package.json` on this repository
