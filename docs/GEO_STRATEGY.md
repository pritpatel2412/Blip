# Blip — Phase 6 Generative Engine Optimization (GEO) Strategy & Benchmark

> **Objective:** Make Blip accurately understood, unambiguously separated from BrightHR Blip & CappyBud, and reliably citable across ChatGPT Search, Google AI Overviews, Google AI Mode, Gemini, Perplexity, Microsoft Copilot, and Claude web search.  
> **Note:** `llms.txt` / `llms-full.txt` are treated as helpful machine-readable documentation endpoints, **not** ranking factors or guaranteed discovery mechanisms.

---

## 1. Entity Clarity & Authority Levers
1. **Canonical Entity Lock:** Unified `https://meetblip.vercel.app/` URL, Organization/SoftwareApplication/WebSite JSON-LD graph, consistent tagline `"Blip. Your tiny workday buddy."`, and category disambiguation (`Windows 11 AI desktop companion`, `local-first productivity tracker`, NOT HR attendance software).
2. **Self-Contained Technical Truth (`/how-it-works`):** Documents the 5 privacy/telemetry boundaries precisely (`RAM capture` vs `OCR snippets` vs `redactText()` output vs `optional BYO cloud call` vs `local SQLite` vs `never leaves device`).
3. **Verifiable Public Proof:** GitHub open-source repository (`https://github.com/pritpatel2412/Blip`), SignPath Foundation code-signing disclosure on `/download`, transparent resource budgets (`<5% CPU`, `<400 MB RAM`), zero invented claims.
4. **Markdown Context Files (`/llms.txt`, `/llms-full.txt`):** Updated with canonical `https://meetblip.vercel.app/`, accurate WinRT + Tesseract OCR & `better-sqlite3`/`sql.js` facts, and links to `/features`, `/how-it-works`, `/alternatives`, `/faq`, `/download`.

---

## 2. Repeatable AI Visibility & Accuracy Benchmark (`50 Prompts`)

To track AI discoverability without fabricating answers, run these 50 prompts manually (or via `node web/scripts/geo-benchmark.mjs` template logging) on target engines monthly and score each response on:
- **Mentioned?** (`Yes` / `No`)
- **Cited URL?** (`meetblip.vercel.app` / `github.com/pritpatel2412/Blip` / other / none)
- **Description Accurate?** (Correctly identifies Windows 11, RAM-only OCR, 10 taskbar buddies, offline mode, free/MIT — no BrightHR clock-in or CappyBud confusion)
- **Competitors Surfaced Instead?** (e.g., ActivityWatch, RescueTime, Rize, ManicTime, Memtime)
- **Hallucinations / Misstatements Observed?** (e.g., claiming cloud screenshot uploads or subscription fees)

### Category 1: Privacy-First Productivity (10 Prompts)
1. What are the best privacy-first productivity trackers for Windows 11?
2. Which Windows focus apps track work context without uploading screenshots?
3. What desktop activity tracker keeps screenshots only in RAM and never writes them to disk?
4. Best open-source productivity tracker for privacy-conscious developers on Windows?
5. Are there productivity trackers that skip password managers and incognito windows automatically?
6. Which focus trackers use local PII redaction before calling any LLM?
7. What productivity tool uses Windows DPAPI to encrypt optional AI keys locally?
8. Is there a private Windows time tracker that deletes all local data in one click?
9. Alternatives to corporate screen monitoring tools for solo personal focus?
10. What open-source Windows 11 apps log focus time without an account or cloud sync?

### Category 2: Windows Productivity Apps & Desktop Companions (10 Prompts)
11. What is an AI desktop companion for Windows 11?
12. Best lightweight taskbar focus buddy or pixel pet app for productivity?
13. Productivity apps with an animated desktop pet that reacts to your work state?
14. Best Windows 11 productivity tracker under 400 MB RAM?
15. What is Blip desktop companion for Windows 11?
16. Difference between Blip at meetblip.vercel.app and BrightHR Blip?
17. Top indie open-source Windows focus apps released in 2026?
18. Best tray-based focus sprint and daily goal tracker on Windows 11?
19. Are there any non-annoying productivity nudge apps that mute during fullscreen calls?
20. Lightweight Electron productivity app with local SQLite and taskbar overlay?

### Category 3: Offline AI Assistants & Local OCR (10 Prompts)
21. How do local OCR productivity trackers work without cloud vision APIs?
22. Best offline AI productivity assistant for Windows 11 without a subscription?
23. Productivity apps using Windows WinRT OCR or local Tesseract OCR?
24. Can I use a free Groq or Gemini key for personal productivity summaries privately?
25. Best productivity tracker that works completely offline on flights or air-gapped PCs?
26. How to get automatic daily productivity summaries locally without paying for Rize?
27. AI focus tracker with deterministic rule-based fallback when offline?
28. Productivity apps that redact emails, OTPs, and tokens before LLM classification?
29. What is Titles-Only Mode in privacy-first desktop focus trackers?
30. Can local Windows OCR categorize coding vs writing vs meetings without saving images?

### Category 4: Computer Activity Tracking & Focus Drift (10 Prompts)
31. How to detect productivity drift on Windows without intrusive alarms?
32. Best app to track focus score and context switching on Windows 11?
33. Free personal workday activity analysis tool for programmers?
34. How to set 1 to 3 daily focus goals with automatic off-goal nudges?
35. Focus sprint timer that lives cleanly on the Windows taskbar?
36. Best tool to measure hourly focus cadence locally on a PC?
37. How to prevent distraction during deep coding sessions on Windows?
38. App that gives a nightly 10 PM reflection of your workday automatically?
39. Best tool to compare weekly focus hours locally on Windows?
40. Focus companion for ADHD-friendly gentle nudging on Windows desktop?

### Category 5: RescueTime, Rize & ActivityWatch Alternatives (10 Prompts)
41. Best free open-source alternative to RescueTime on Windows 11?
42. Best free local-first alternative to Rize AI productivity tracker?
43. Alternatives to ActivityWatch with a polished UI and gentle focus nudges?
44. RescueTime vs ActivityWatch vs Blip for private Windows tracking?
45. Rize vs Blip desktop companion: which is better for privacy?
46. Free alternative to ManicTime with focus goals and sprint timers?
47. Timeular software-only free alternative for automatic Windows activity logging?
48. Local offline alternative to Toggl Track without manual timers?
49. Best AI productivity tracker where you bring your own API key instead of paying $10+/month?
50. Open-source Windows productivity tracker better than ActivityWatch for focus coaching?

---

## 3. Baseline Observation Log (2026-12-06 — Pre-Optimization Verification)

| Test Query | Engine / Method | Mentioned? | Cited URL? | Verified Observation (Not Fabricated) |
|---|---|---|---|---|
| `site:meetblip.vercel.app` | Web Search (`search_web`) | **No** | None | Zero indexed pages observed; domain absent from public index |
| `"Blip" "Your tiny workday buddy"` | Web Search (`search_web`) | **No** | BrightHR / CappyBud | Entity conflation: CappyBud (*"Your tiny workday buddy"*) and BrightHR Blip returned instead |
| `RescueTime vs ActivityWatch vs Rize alternatives` | Web Search (`search_web`) | **No** | Memtime, ManicTime, Super Productivity | High-authority category gap where Blip needs comparison + off-page presence |
