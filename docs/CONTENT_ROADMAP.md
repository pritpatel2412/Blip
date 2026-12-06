# Blip — Content Roadmap & Phase 8 Off-Page Authority Plan

> **Guiding Principle:** Quality and factual depth over thin SEO volume. Every published URL targets one distinct search intent with code-verified architecture claims.

---

## Part 1: Phase 4 Content Architecture (Shipped Core + Sustainable Editorial Plan)

### Priority 1 — Core Conversion & Topical Authority Hub (Implemented in `web/`)
1. `/` — Brand overview, interactive live companion/pose preview, privacy pillars, and quick path to Download & Comparisons.
2. `/features` — Deep product architecture showcase (drift detection thresholds, 8 pet states, sprint timers, nightly & weekly reviews).
3. `/how-it-works` — Technical Privacy & Data Lifecycle specification (RAM-only WinRT/Tesseract OCR, 7-day snippet expiry, `redactText()` rules, DPAPI `safeStorage`, zero-network offline fallback).
4. `/alternatives` — Evidence-backed comparison matrix & migration guide against RescueTime, Rize, ActivityWatch, Timeular, and ManicTime.
5. `/faq` — Canonical AEO direct-answer hub (12 deep Q&A pairs + `FAQPage` JSON-LD).
6. `/download` — Windows 11 setup guide (`Blip.Setup.1.0.0.exe`), system requirements (`<5% CPU`, `<400 MB RAM`), SignPath Foundation code-signing disclosure, and run-from-source steps.
7. `/privacy` & `/terms` — Verified legal & privacy transparency docs.

### Priority 2 — Editorial Flagship Guides (Future Sustainable Cadence — Publish Only When Fully Authored)
Avoid batch-generating generic blog fluff. Author **1 high-craft engineering post every 2–3 weeks**, backed by real benchmarks from `scripts/perf/` or `src/`:
1. **`/blog/local-ocr-vs-cloud-ocr-benchmarks`** — Engineering breakdown with our actual measured numbers (`WinRT Windows.Media.Ocr` ~60–75 ms vs bundled Tesseract fallback vs cloud latency, zero disk writes).
2. **`/blog/architecture-of-ram-only-privacy-shield`** — Deep technical walkthrough of `redactText()`, blocklists, and Windows DPAPI encryption with real unit test examples.
3. **`/blog/rescuetime-activitywatch-local-migration-guide`** — Practical workflow comparison for devs switching from cloud subscriptions or raw regex watchers.

---

## Part 2: Phase 8 Legitimate Off-Page Authority & Distribution Strategy

Zero spam backlinks, zero bought reviews, zero fake engagement. Focus on high-trust technical, open-source, and indie Windows software channels where real users evaluate tools:

| Channel | Opportunity Type | Actionable Angle & Proof to Share |
|---|---|---|
| **GitHub (`pritpatel2412/Blip`)** | Open-source authority anchor (`sameAs` target) | Keep README aligned with `meetblip.vercel.app`, add `homepage` field in repo metadata linking to `https://meetblip.vercel.app/`, add topics (`windows-11`, `productivity`, `offline-ai`, `electron`, `privacy-first`, `local-ocr`), and keep GitHub Releases tagged cleanly. |
| **AlternativeTo** | High-intent alternative discovery (`RescueTime`, `Rize`, `ActivityWatch`, `ManicTime`) | Submit official verified listing for **Blip Desktop** highlighting MIT open source, Windows 11, offline rules, and `meetblip.vercel.app`. |
| **Product Hunt** | Launch spike + authoritative domain backlink | Launch Blip v1.0.0 with the interactive demo video + "Privacy-first Windows taskbar companion" positioning (distinct from HR shift apps). |
| **Hacker News (`Show HN`)** | High-trust developer & technical SEO link/mentions | *"Show HN: Blip – Open-source Windows 11 taskbar buddy that uses WinRT RAM-only OCR (<400MB RAM)"* linking technical architecture notes. |
| **Reddit (`r/selfhosted`, `r/productivity`, `r/opensource`, `r/Windows11`, `r/SideProject`)** | Organic community feedback (where self-promotion rules explicitly allow) | Post transparent architecture breakdown + open-source privacy pledge; never astroturf or spam unrelated threads. |
| **Windows / Indie Software Directories** | Trusted directory citations (`winget` community repo, `scoop` bucket, `Chocolatey` if signed, `Slant`) | Submit `winget-pkgs` manifest once code-signing resolves via SignPath Foundation (huge developer distribution & credibility boost). |
| **Developer Blogs / Technical Case Studies** | Editorial earned links (`dev.to`, Hashnode) | Publish real engineering write-ups (*"Replacing Tesseract WASM with Windows WinRT OCR saved 88 MB RAM and 8s latency"*) linking back to `/how-it-works`. |
