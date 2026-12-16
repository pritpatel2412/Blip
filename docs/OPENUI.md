# Blip Generative Nightly Recap (OpenUI Architecture)

Blip `v1.0.8` upgrades the Nightly Recap screen ("Blip Draws Your Day") using OpenUI (`@openuidev/react-lang@^1.3.0`, `@openuidev/lang-core@^1.3.0`, `zod@^3.25.76` via `zod/v4`) wrapped in strict local validation, host-bound numeric data, deterministic offline fallbacks, and Blip's Framer dark pixel-art theme.

---

## 1. Bundle Isolation & Lazy Loading

- The **Taskbar Pet Overlay** (`src/renderer/PetOverlay.tsx`) and Dashboard shell entry (`index-*.js`, `243.99 kB` raw / `75.64 kB` gzip) never import OpenUI.
- [`src/renderer/openui/OpenUiRecapView.tsx`](../src/renderer/openui/OpenUiRecapView.tsx) (`~207 kB` raw / `~65 kB` gzip including parser, runtime, `zod/v4`, and styling) is loaded on demand via `React.lazy(...)` only when clicking the **Nightly** tab or manually generating a recap.
- In the Electron main process, [`src/summary/summaryManager.ts`](../src/summary/summaryManager.ts) also lazy-loads `../shared/openui` (`loadOpenUi()`) so cold startup adds zero parser/schema overhead.

---

## 2. Whitelisted Component Library & Action Constraints

All generative UI components and props are declared once in [`src/shared/openui/spec.ts`](../src/shared/openui/spec.ts) and rendered by [`src/renderer/openui/library.tsx`](../src/renderer/openui/library.tsx):

| Component | Purpose | Host Data / Limits |
| --- | --- | --- |
| `RecapLayout(header, stats, blocks)` | Root layout container | `1–6` stat tiles, `1–12` body blocks |
| `RecapHeader(petName, mood, dateLabel)` | Companion status card | Displays smooth `256x256` pet sprite & mood pill (`max 40` chars/field) |
| `StatTile(label, value, unit?, trend?)` | Big metric tile | Values bind to host `$variables` (`$focusScore`, `$focusMinutes`, `$longestStreakMin`, `$activeHours`, `$meetingMinutes`, etc.) |
| `FocusTimeline(segments)` | Segmented activity bar | Bound to `$timelineSegments` (max 12) |
| `CategoryBars(items)` | Time share breakdown bars | Bound to `$categoryItems` (max 10) |
| `GoalChecklist(goals)` | Read-only goal checklist | Bound to `$goals`; plain text only, `max 12` goals |
| `Callout(tone, text)` | Highlight card (`win` / `drift` / `neutral`) | Plain text only (`max 400` chars) |
| `PetSays(text)` | Companion encouragement bubble | Plain text only (`max 200` chars) |
| `NextStepCard(text, actionLabel, action?)` | Tomorrow's single next step | Only permits `@SetFirstStep(stepText)` (`max 160` chars) |

**Allowed custom actions:** Only `@SetFirstStep(stepText)` is registered (`SetFirstStepAction`), writing a single goal row for tomorrow (`getNextLocalDateString()`). Built-in OpenUI actions such as `@OpenUrl` and `@ToAssistant` are omitted from the schema and explicitly rejected by both the validator and `onAction` handler.

---

## 3. Numbers Integrity, Prompt Injection Defense & Validation Caps

Before any streamed or saved OpenUI Lang string reaches React or SQLite, [`src/shared/openui/validator.ts`](../src/shared/openui/validator.ts) runs deterministic AST and regex checks:

1. **Structural & resource caps (`OPENUI_CAPS`):**
   - `<= 8,000` total characters
   - `<= 80` AST element nodes
   - `<= 60` OpenUI statements
   - `<= 400` chars per general string prop (`<= 200` chars `PetSays`, `<= 160` chars `@SetFirstStep`)
   - Root element must strictly be `RecapLayout`.
2. **Dangerous syntax rejection:** Rejects HTML tags (`<...>`), `http://` / `https://` / `javascript:` / `data:text/html` links, markdown links, `Query(...)` / `Mutation(...)`, non-whitelisted `@Actions`, unknown component names, and LLM `$var = ...` state re-assignments.
3. **Host `$variable` binding & Grounded Numbers check:**
   - All numeric stats bind to host `initialState` (`OpenUiHostBindings` inside `src/shared/types.ts`).
   - `buildAllowedNumbersSet(bindings)` extracts allowed numbers strictly from SQLite aggregates, dates, hours, and category splits — **never** from untrusted user goal titles.
   - Any numeric literal appearing inside LLM text props or stat literals that is missing from `allowedNumbers` triggers rejection (`ungrounded_number:...`) and transparent deterministic fallback.
4. **Prompt sanitization:** `sanitizeUntrustedPromptText()` strips newlines, angle brackets, markdown/OpenUI triggers (`$`, `@`, `=`, `{`, `}`, `[`, `]`, backticks), and inline links before wrapping goals inside `<untrusted_goals>`. All UI text renders through standard React text nodes (`0` `dangerouslySetInnerHTML`, `0` `<a>` tags).

---

## 4. Fallback Chain, Offline Guarantee & Rate Limits

1. **Live Streaming (Optional):** If the user configures a Groq key and enables a cloud provider, `GroqProvider.streamText` (`llama-3.3-70b-versatile`) streams OpenUI Lang lines over SSE with a hard `20,000 ms` overall request+body timeout and `AbortController` cancellation on navigation/unmount (`summary:openuiCancel`).
2. **Post-Stream / Offline Fallback:** If the user is offline, using `Offline Rules` (`NullProvider`), rate-limited (`429`), timed out, or the validator flags an invalid/ungrounded AST, `buildDeterministicOpenUiRecap` ([`src/shared/openui/fallback.ts`](../src/shared/openui/fallback.ts)) compiles an adaptive OpenUI template tailored to `light-day`, `deep-focus`, `high-switch`, or `balanced` days.
3. **Render Crash Boundary:** Inside the renderer, `OpenUiErrorBoundary` (`OpenUiRecapView.tsx`) synchronously validates cached programs and falls back cleanly to `ClassicPlainRecap` on any unexpected runtime error.
4. **Persistence & Quotas:**
   - Stored inside the existing `daily_summaries (date, json)` table alongside structured aggregates (no SQLite schema migration). Reopening past days or pre-`v1.0.8` summaries renders cleanly with **zero** LLM calls.
   - Manual **Regenerate** is capped at **`3` regenerations per local day** (`openui_regen_quota` in `settings`).

---

## 5. Inspectability, Demo Mode & Privacy

- **Under the hood drawer:** Clicking **Under the hood** opens a monospace DSL inspector showing `valid` vs `fallback used`, the exact fallback reason if triggered, and a **Replay generation** button that animates stored OpenUI tokens locally with **0** network calls.
- **Demo Mode (`BLIP_DEMO=1` or Settings):** Tapping the version label in Settings 5 times reveals **Developer & Demo Mode**, switching temporarily to an isolated `:memory:` database without modifying `%APPDATA%\blip\blip.db`.
- **Share PNG card:** Generates an allowlisted PNG card ([`src/main/activity/shareCard.ts`](../src/main/activity/shareCard.ts)) containing only Focus Score, active hours, longest streak, meeting count, category split, and date/pet art — zero window titles, URLs, OCR text, or goal text.
- **No external OpenUI Cloud or telemetry:** Blip uses OpenUI's open-source parser/renderer libraries strictly locally (`publishObservability={false}`, `OPENUI_TELEMETRY_DISABLED=1`). In [`vite.config.ts`](../vite.config.ts), `stripOpenUiTelemetryPlugin` removes static third-party CloudFront/PostHog constants embedded inside `@openuidev/lang-core` so compiled bundles contain **0** external font, analytics, or CDN URLs.
