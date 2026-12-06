# Blip — Phase 7 & 9 Core Web Vitals, Analytics & Search Performance Report

> **Important Epistemic Separation:** All Core Web Vitals and Lighthouse measurements below are actual CLI captures from 2026-12-06. Live organic clicks, impressions, CTR, and rank positions are pending Vercel deployment and Search Console / Bing Webmaster indexing (`site:meetblip.vercel.app` showed zero indexed documents during Phase 0 baseline audit).

---

## 1. Measured Core Web Vitals & Lighthouse Scores (Before vs. After)

| Run Scope | Perf | Accessibility | Best Practices | SEO | Agentic Browsing | FCP | LCP | CLS | TBT | Speed Index |
|---|---|---|---|---|---|---|---|---|---|---|
| **Baseline Live Desktop** (`https://meetblip.vercel.app/`, `task-1286`) | `99` | `100` | `100` | `100` | `75` | `1.8 s` | `1.8 s` | `0` | `20 ms` | `1.9 s` |
| **Post-Fix Mobile** (Local `dist/` Vercel simulation, `task-1375`) | **`95`** | **`100`** | **`100`** | **`100`** | **`100`** | **`0.9 s`** | **`0.9 s`** | **`0`** | `250 ms` | `1.7 s` |
| **Post-Fix Desktop** (Local `dist/` Vercel simulation, `task-1375`) | **`100`** | **`100`** | **`100`** | **`100`** | **`100`** | **`0.3 s`** | **`0.3 s`** | **`0.004`** | **`0 ms`** | **`0.6 s`** |

*Targets Met:* LCP `<= 2.5s` (`0.9s` mobile / `0.3s` desktop), CLS `<= 0.1` (`0` / `0.004`), Lighthouse Performance `>= 90` (`95` mobile / `100` desktop). *(Note: INP requires Chromium field/CrUX or user interaction telemetry post-deploy; lab `TBT` is `0 ms` desktop / `250 ms` 4x-throttled mobile.)*

---

## 2. Privacy-Respecting Measurement & Verification Stack

Because Blip explicitly pledges *"zero analytics, crash telemetry, or advertising cookies on either the desktop app or this website"* (`PrivacyPage.tsx`), third-party cookie-based trackers (standard GA4 cookies / Clarity session replay) should **not** be injected without updating the privacy policy and consent UX. Instead, use **zero-cookie / server-side search telemetry**:

| Tool / Method | Purpose | Status (2026-12-06) |
|---|---|---|
| **Google Search Console** (`google445e6722b2b4a5de.html`) | Track organic clicks, impressions, average position, CTR, indexed pages, and Core Web Vitals field CrUX data | HTML verification file deployed (`200 OK`); needs live sitemap resubmission after deploy |
| **Bing Webmaster Tools + IndexNow** | Track Bing / Microsoft Copilot search impressions and accelerate crawl discovery | Pending post-deploy owner verification & sitemap submit |
| **Vercel Analytics (Cookieless) / Server Logs** | Optional privacy-respecting pageviews & `.exe` download link referrer metrics without cookies or PII | Optional (enable in Vercel dashboard if desired while updating disclosure text) |
| **GitHub Releases API** | Actual `.exe` installer download counts (`Blip.Setup.1.0.0.exe` release asset `download_count`) | Live & free (`https://api.github.com/repos/pritpatel2412/Blip/releases`) |
| **Google Rich Results Test & Schema Validator** | Validate live `SoftwareApplication`, `FAQPage`, `HowTo`, `TechArticle`, and `BreadcrumbList` | Run against live URLs post-deploy |
| **PageSpeed Insights** (`https://pagespeed.web.dev/`) | Real Chrome UX Report + remote mobile throttling validation on `meetblip.vercel.app` | Run post-deploy |
| **50-Prompt GEO Benchmark Ledger** | Track brand mentions, citations, and brighthr/CappyBud disambiguation in AI answers | Template generated at `docs/geo-benchmark-ledger.json` (`node scripts/seo-check.mjs` + `node scripts/geo-benchmark.mjs`) |

---

## 3. Initial Keyword & SERP Observation Baseline Log

| Date | Country | Device | Query | Engine | Observed Domain Status | Target Primary Route | Notes |
|---|---|---|---|---|---|---|---|
| `2026-12-06` | IN (local test) | Desktop | `site:meetblip.vercel.app` | Web Search | Not indexed (`0` URLs returned) | `/` | Pre-deploy baseline (likely impacted by `blip-desktop` default canonical & Soft 404 rewrites) |
| `2026-12-06` | IN (local test) | Desktop | `"Blip" "Your tiny workday buddy"` | Web Search | Not ranked (CappyBud & BrightHR Blip returned) | `/` | Confirms need for `"Blip Desktop"` disambiguation |
| `2026-12-06` | IN (local test) | Desktop | `RescueTime vs ActivityWatch vs Rize alternatives` | Web Search | Not mentioned (Memtime, ManicTime, Super Productivity ranked) | `/alternatives` | Target cluster for newly built `/alternatives` + off-page AlternativeTo/GitHub links |
| `2026-12-06` | IN (local test) | Desktop | `best Windows 11 focus assistant privacy first no screenshots` | Web Search | Not mentioned | `/how-it-works`, `/faq` | High-intent cluster directly aligned with WinRT/Tesseract RAM-only proof |
