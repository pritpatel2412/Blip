---
trigger: always_on
description: Blip engineering workflow, quality gates, privacy and security rules. Applies to every task in this repo.
---

# Blip engineering rules

Blip is a Windows desktop pet companion (Electron + TypeScript + SQLite). It is local-first and privacy-first.
Target machine: Intel i5-1335U, 16 GB RAM, no discrete GPU. Budget for the whole project is 0 rupees: no paid services.

## Workflow for every phase (docs/build/phase-N-*.md)
1. Read docs/BUDDY_SPEC.md and the phase file completely BEFORE touching code.
2. Write docs/build/logs/phase-N.md: each acceptance criterion mapped to the exact test that will prove it. Plan first, code second.
3. Branch from main: `feat/phase-N-<slug>`. Small commits with conventional messages.
4. Build pure logic first (unit tested), then wiring, then UI.
5. Test on four levels: unit/property tests, integration tests (real SQLite temp file), simulation (persona runs), and END-TO-END tests that drive the real Electron app with Playwright (`BLIP_E2E=1`, temp userData folder, fake clock). Save screenshots of key screens to docs/build/logs/screens/phase-N/.
6. Gates (all must pass): typecheck, lint, all tests, production build, `npm run perf:smoke`, privacy tests.
7. Review your own full diff like a hostile reviewer. Fix what you find. Re-run the gates.
8. Update CHANGELOG.md and any affected docs.
9. Push the branch and open a PR with `gh pr create` using the report template below. DO NOT merge, tag, release, or push to main. Never force-push. Never use --no-verify.
10. STOP after the report. Do not start the next phase.

## Non-negotiables
- Never skip, delete, loosen or `.skip` a failing test, privacy test or gate to get green. Fix the cause. If it is truly impossible, stop and say so in the report.
- Game logic is deterministic: inject `Clock` and `Rng`; no `Date.now()` or `Math.random()` inside src/main/buddy. Same seed plus same inputs gives the same output.
- Every stat change is an event with a `reason_code` so it can be explained to the user. Rules are versioned. Migrations are tested and take an automatic backup first.
- All balance numbers live in `src/main/buddy/balance.json`. No magic numbers in code.
- NEVER log keystrokes, typing speed or key content. Not now, not as an option.
- Untrusted text (window titles, OCR text, goals, LLM output, imported files) is rendered as plain text only (no innerHTML), validated by a schema and length-limited.
- Share cards, exports, logs, telemetry and LLM prompts contain only allowlisted typed fields. Never raw titles, OCR text or goal text unless the user switched that exact item on.
- Every new network endpoint must be listed in docs/NETWORK.md with purpose, payload and consent gate. Default is no network. Core features must work offline.
- Keep Electron hardening (contextIsolation, sandbox, strict CSP, schema-validated IPC). Test hooks for e2e must NOT exist in the production build, and a test must prove it.
- Performance budgets: idle CPU under 3% average, RAM under 400 MB total, buddy engine tick under 5 ms p95, no database write per capture tick (batch them), animation at 60 fps.
- Do not refactor unrelated code. Put side findings in the report.
- If a requirement is ambiguous, choose the safest simple option, write it under "Decisions" in docs/build/logs/phase-N.md, and continue.

## Report template (PR body and final message)
What shipped | How to try it (3 steps) | Test evidence (counts, e2e scenarios, screenshot paths) | Performance numbers vs budget | Privacy and security notes | Decisions made | Known gaps | Suggested next step.
