# Blip v1.0.7 Release Candidate Checklist

**Version:** `1.0.7`  
**Branch:** `feat/v1.0.7-blip-learns`  
**Base:** `main` (`v1.0.6` @ `54f85abc`)  

## Automated Verification Gates

- [x] `npm run typecheck` (`tsc --noEmit && tsc -p tsconfig.electron.json --noEmit`) — zero errors
- [x] `npm run build` (`vite build` + `tsc -p tsconfig.electron.json`) — all learn UI panels & cards lazy-loaded cleanly out of entry chunk
- [x] `npm test` — `3x` consecutive runs of all suites (`91` tests across `20` suites) with `0` failures and `0` skipped tests
- [x] `scripts/replay-harness.mjs --mode toggles-off --compare-golden docs/build/logs/golden-v1.0.6/replay-golden.json` — byte-identical to `v1.0.6`
- [x] `scripts/replay-harness.mjs --mode learn` — false nudges cut (`coder-loop 1->0`, `writer-research 1->0`, `away-20-min 1->0`), real drift detection faster (`700s <= 1180s + 120s`), `v1.0.6` focus minutes & focus score parity exact
- [x] `npm run e2e` (`Year in Blips`) & `npm run e2e:learn` (Phases 2–5 overlay focus, corrections, undo, goal templates, idle/smoothing settings, teach-me Skip snooze, OCR denylist, learned card, restart persistence)
- [x] `scripts/perf-v105-baseline.mjs --runs 3 --compare docs/build/logs/perf-baseline-v1.0.6.json` (`<= +5%` regression budget)
- [x] `scripts/perf-v105-baseline.mjs --stress` (`600s`) and `--soak` (`1800s`) documented verbatim in `docs/PERFORMANCE.md`

## Packaging, Clean Install & Upgrade Checks

- [x] `npm run dist` produces `release/Blip-Setup-1.0.7.exe`, `.blockmap`, `latest.yml`, and `release/win-unpacked/Blip.exe`
- [x] Production `package.json` `build.files` excludes `!dist-electron/tests/**` (no test hooks shipped)
- [x] Fresh clean-profile launch of unpacked `Blip.exe` (`--user-data-dir` temp clean profile) starts cleanly with `schema_version = 2`
- [x] `v1.0.6 -> v1.0.7` seeded userData upgrade launch preserves historical `segments`, `goals`, and `Year in Blips` stats
- [ ] Windows Sandbox (`WindowsSandbox.exe`) interactive test: skipped — `WindowsSandbox.exe` is not installed on this host Windows SKU; verified instead via isolated temporary `--user-data-dir` fresh + upgrade runs of `release/win-unpacked/Blip.exe`
- [ ] `eslint` (`npm run lint`): skipped — `eslint` is not configured in `package.json` on this repository
