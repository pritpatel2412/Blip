# Phase 1: OpenUI Discovery Spike & Architecture Verification

**Repository:** `github.com/thesysdev/openui`  
**Verified Locally Against:** `@openuidev/react-lang@1.3.0`, `@openuidev/lang-core@1.3.0`, `zod@3.25.76` (installed cleanly inside throwaway `spikes/openui/`)  
**Host Stack:** Electron `33.4.11` (`contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`), React `19.0.0`, Vite `6.0.1`

---

## 1. Packages, Versions, Licenses & Vite / Electron Compatibility

| Package | Verified Version | License | Unpacked Size | Role |
| --- | --- | --- | ---: | --- |
| `@openuidev/react-lang` | `1.3.0` | **MIT** | `794,698 B` (~795 KB) | React runtime, `<Renderer />`, hooks (`useTriggerAction`, `useIsStreaming`, `useStateField`, `useRenderNode`) |
| `@openuidev/lang-core` | `1.3.0` | **MIT** | `1,781,122 B` (~1.78 MB) | Parser (`createParser`, `createStreamingParser`), AST evaluator, `createLibrary`, `generateSystemPrompt` |
| `@openuidev/devtools` | `0.3.2` (dep of `react-lang`) | **MIT** | ~820 KB | **Dev-only**: guarded by `if (process.env.NODE_ENV === "development")` (`spikes/openui/node_modules/@openuidev/react-lang/dist/index.mjs#L19`) and completely tree-shaken in Vite production builds |
| `@openuidev/observability` | `0.0.4` (dep of `react-lang`) | **MIT** | ~25 KB | In-memory `Symbol.for("openui.observability")` event bus (`dist/index.mjs`); zero HTTP requests |
| `zod` | `3.25.76` (peerDep `^3.25.0 \|\| ^4.0.0`) | **MIT** | ~650 KB | Schema definition via `import { z } from "zod/v4"` (bundled in `zod >= 3.25`) |
| *Excluded:* `@openuidev/react-ui` | `0.20.5` | MIT | `17,724,530 B` (~17.7 MB) | **Not needed**: pulls 25+ Radix/D3/KaTeX/Markdown deps. Blip uses its own dark pixel-themed library on top of `@openuidev/react-lang`. |

- **Total spike install:** `9` npm packages (`spikes/openui/node_modules`).
- **React 19 + Vite 6 + ESM:** Works natively (`@openuidev/react-lang` peerDeps `"react": "*"`, ESM `dist/index.mjs`, built cleanly in `1.15s` by Vite `6.4.6` with zero extra shims). `@modelcontextprotocol/sdk` is an unused peerDep unless MCP `toolProvider` is passed; Vite does not bundle or require it.

---

## 2. OpenUI Lang Syntax, Prompt Generation, Streaming & Error Reporting

- **Language syntax** (`@openuidev/lang-core/README.md`, verified in `spikes/openui/src/LazyRecapPane.tsx`): Line-oriented `identifier = Expression` statements with `root` entry point, positional arguments (`TypeName(arg1, arg2)`), references across statements, `$variables` (`$focusMinutes`), and `@ActionName(...)` calls:

```txt
root = RecapLayout(hdr, [s1, s2], [c1, p1, n1])
hdr = RecapHeader("Mochi", "Focused", "Dec 14")
s1 = StatTile("Deep Focus", $focusMinutes, "min")
s2 = StatTile("Focus Score", $focusScore, "/100")
c1 = Callout("win", "Solid coding streak in VS Code with minimal context switches.")
p1 = PetSays("You stayed locked in all morning. Rest well tonight!")
n1 = NextStepCard("Finish OpenUI spike tests first thing tomorrow", "Set as tomorrow's first step", @SetFirstStep("Finish OpenUI spike tests"))
```

- **System prompt generation:** `library.prompt({ preamble, bindings: true, examples, additionalRules })` (`@openuidev/react-lang` README & `lang-core/dist/validation-D3Z6TKbu.d.mts#L519`) compiles all Zod prop signatures, argument order rules, custom `@Action` syntax, and examples deterministically (`8,072` chars measured on the 6-component spike library via `spikes/openui/prompt-audit.mjs`).
- **Streaming partial parse:** `createStreamingParser(library.toJSONSchema(), library.root)` and `<Renderer isStreaming={true} />` call `autoClose()` and re-parse incrementally as chunks arrive (`p1.meta.incomplete === true`, `unresolved: ["s1", "c1"]` rendered already-complete `hdr` without throwing).
- **Error reporting:** `result.meta.errors` and `<Renderer onError={(errs) => ...} />` emit typed `OpenUIError` items (`unknown-component`, `missing-required`, `null-required`, `type-mismatch`, `excess-args`, `unknown-function`, `inline-reserved`, `no-root`). Unknown components like `BadWidget("oops")` are safely omitted (`code: "unknown-component"`) instead of rendered or throwing.

---

## 3. Custom Component Library & Host Data Binding

- **Custom component library:** Defined strictly using `defineComponent({ name, description, props: z.object(...), component })` and `createLibrary({ root: "RecapLayout", components: [...], actions: [...] })`. Sub-component slots use `.ref` (`RecapHeader.ref`, `z.array(StatTile.ref).max(4)`), rejecting unapproved components at parse time.
- **Host data bindings (`initialState`):** Verified in `@openuidev/react-lang/dist/index.mjs#L751` and `@openuidev/lang-core/dist/validation-Bv8wBmzC.mjs#L4112-L4124`:
  - Passing `initialState={{ $focusMinutes: 142, $focusScore: 88 }}` binds every `$varName` reference at evaluation time.
  - Critically, `Store.initialize(defaults, persisted)` writes `bindingDefaults` (`$varName` from host `initialState`) **before** applying program defaults (`if (!state.has(key))`), meaning an LLM emitting `$focusMinutes = 999` **cannot overwrite host-supplied `$focusMinutes`** during render initialization.
  - We will still pair this with a dedicated Phase 2 **numbers validator** covering literal numeric literals inside strings/props.

---

## 4. Actions & Whitelisting

- **How actions work:** Custom actions use `defineAction({ name: "SetFirstStep", description, params: z.object({ stepText: z.string().max(160) }) })`. Components receive the evaluated `ActionPlan` (`{ steps: [{ type: "custom_action", name, params }] }`) in `props.action` and invoke `const triggerAction = useTriggerAction()` (`react-lang/dist/index.mjs#L277,L900`).
- **Restricting actions cleanly:**
  1. Schema restriction: use `action: SetFirstStepAction.ref.optional()` instead of generic `action()`, omitting `OpenUrl` and `ToAssistant` from the component schema.
  2. Renderer/host defense in depth: `onAction={(ev) => { if (ev.type !== 'SetFirstStep') return; ... }}` ignores any other action step (`open_url`, `continue_conversation`, etc.), and in Phase 2 the post-parser validator rejects programs containing non-whitelisted action steps.
- **Spike empirical verification:** Clicking the Electron-rendered button invoked `onAction` with `SetFirstStep:{"stepText":"Finish OpenUI spike tests"}`.

---

## 5. Hosted Service / Cloud vs Local-Only Path

- `@openuidev/lang-core` supports `{ cloud: true }` (OpenUI Cloud), **which Blip does not use**.
- Passing the locally generated `library.prompt(...)` string to any OpenAI-compatible or custom model endpoint — specifically Blip's existing `GroqProvider` (`https://api.groq.com/openai/v1/chat/completions`, `llama-3.3-70b-versatile`) with the user's own Groq key, or deterministic offline OpenUI Lang templates when offline / unkeyed — runs **100% locally with zero Thesys/OpenUI Cloud account or API key**.

---

## 6. Electron / CSP, Network & Telemetry Audit

- **Production bundle check (`spikes/openui/verify-spike.mjs`):**
  - Scanned all emitted Vite JS chunks (`index-CWnF4soX.js` and `LazyRecapPane-BBzYtIhB.js`): `hasEval: false`, `hasDevtools: false` (stripped by `NODE_ENV=production`), `hasExternalHttp: false` (`0` remote fonts, CDN scripts, PostHog URLs, or OpenUI Cloud URLs).
- **Strict-CSP Electron test (`verify-spike.mjs`):**
  - Launched real `electron.exe` with `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, and CSP `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'none'; img-src 'self' data:;`.
  - Streamed all 7 lines of OpenUI Lang over time -> rendered `"Mochi's Daily Recap"`, `"142 min"`, `"88 /100"`, `Callout`, `PetSays`, `NextStepCard` with **`consoleErrors: []` (0 CSP errors, 0 parse errors)**.
- **Telemetry caveat discovered during audit (`@openuidev/lang-core`):**
  - **Install-time (`postinstall.cjs` / `dist/postinstall.mjs#L171`):** `@openuidev/lang-core` ships an npm `postinstall` script sending pseudonymous package/CI metadata to PostHog unless `OPENUI_TELEMETRY_DISABLED=1` or `DO_NOT_TRACK=1` is set (`spikes/openui` npm install blocked install scripts automatically or flagged via npm warn; we should add `OPENUI_TELEMETRY_DISABLED=1` to CI/dev scripts / `.npmrc` docs and keep `lang-core` runtime telemetry disabled).
  - **Runtime:** Confirmed in `lang-core/README.md#L178-L187` and code scan that runtime usage telemetry is **opt-in** (`OPENUI_RUNTIME_TELEMETRY_ENABLED=1`), and explicitly **never runs in browser or worker runtimes**. No runtime HTTP calls are made from Blip's renderer or main process.

---

## 7. Lazy-Loaded Bundle Impact (Measured With Vite `6.4.6`)

| Asset Chunk | Raw Size | Gzipped Size | Notes |
| --- | ---: | ---: | --- |
| Spike Entry (`index-CWnF4soX.js`) | `225.73 KB` | `70.40 KB` | React `19.0.0` runtime shell without OpenUI |
| Lazy OpenUI Chunk (`LazyRecapPane-BBzYtIhB.js`) | `170.32 KB` | `54.02 KB` | `@openuidev/react-lang` + `@openuidev/lang-core` parser/runtime + `zod/v4` + 6 custom components |

Note: Blip's existing overlay (`src/renderer/PetOverlay.tsx`) and dashboard startup entry (`index-_wTqFtxq.js`, `243.96 KB` raw / `75.62 KB` gzipped) will add **~0 KB** to initial load when `OpenUiRecapView` is loaded behind `React.lazy(...)`.

---

## 8. Groq `llama-3.3-70b-versatile` 20-Call Benchmark & GATE 1 Decision

- **Script prepared:** `spikes/openui/groq-bench.mjs` calls `https://api.groq.com/openai/v1/chat/completions` (`llama-3.3-70b-versatile`, `temperature: 0.3`, `20` runs across 4 daily summary profiles) and parses each output with `createParser(library.toJSONSchema(), 'RecapLayout')`.
- **Execution status (`GATE 1`):** **`BLOCKED on GROQ_API_KEY`** — `GROQ_API_KEY` is not present in process, User, or Machine environment variables on this host (`ENV_GROQ=False`, `USER_GROQ=False`, `MACHINE_GROQ=False`), and Blip never reads another user profile's encrypted key store silently.
- **Architectural Go / No-Go:** **Technical GO** on OpenUI compatibility (MIT license, zero runtime telemetry, clean Vite code-split `+54 KB` gzipped, `0` CSP errors in sandboxed Electron, host `$variable` binding immunity, and custom `defineAction` whitelisting). **Pending before Phase 2:** run the 20-call Groq benchmark (`$env:GROQ_API_KEY="..."; node spikes/openui/groq-bench.mjs`) to verify valid-parse rate `>= 80%`.
