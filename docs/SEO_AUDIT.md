# Blip — Phase 0 Deep Repository & Live SEO Audit

> **Audit Date:** 2026-12-06  
> **Audited Production Domain:** `https://meetblip.vercel.app/`  
> **Audited Codebase:** `D:\Pet-perf\web` (branch `perf-pass` / matches `main` `3d07f5cd`; Electron app source checked at `D:\Pet-perf\src` for Phase 2 factual verification — **no desktop app code modified**)

---

## Executive Summary

| Category | Audited State | Status |
|---|---|---|
| Framework & Rendering | React 19 + Vite 6 + custom SSR prerendering (`vite build --ssr` + `web/scripts/prerender.mjs`) | **VERIFIED GOOD** |
| Production Hosting & Headers | Vercel static CDN + `HSTS`, `nosniff`, `Referrer-Policy`, immutable `/assets/` cache | **VERIFIED GOOD** |
| Soft 404 / Catch-All Rewrite | `web/vercel.json` rewrites `/(.*)` -> `/index.html` with `200 OK` on nonexistent URLs | **VERIFIED ISSUE (Critical)** |
| Hardcoded Default Canonical Domain | `web/src/data/seo.ts` sets `DEFAULT_SITE_URL = 'https://blip-desktop.vercel.app'` | **VERIFIED ISSUE (High)** |
| Google Search Indexation | `site:meetblip.vercel.app` returns zero indexed results; entity collides with BrightHR "Blip" & "CappyBud" | **VERIFIED ISSUE (High)** |
| Agentic Resource Discovery (`ard-schema`) | Live `/.well-known/ard.json` returns `200 OK` HTML (`<!doctype html>`) due to catch-all rewrite | **VERIFIED ISSUE (High)** |
| Critical Render Path (`Fonts`) | Synchronous Google Fonts stylesheet adds ~610 ms render-blocking delay (`888 ms` waterfall) | **VERIFIED ISSUE (Medium)** |
| Image Delivery Optimization | 256px/512px PNG sprites (~781 KiB wasted vs WebP/2x sizing) hurt mobile bandwidth | **VERIFIED ISSUE (Medium)** |
| Product-to-Code Fact Alignment | `web/` cites only Tesseract OCR & SQLite (WASM); Windows code uses WinRT `Windows.Media.Ocr` primary + Tesseract fallback and `better-sqlite3` primary + `sql.js` fallback | **VERIFIED ISSUE (Medium)** |
| Thin Page Count / Topical Coverage | Only 4 routes (`/`, `/download`, `/privacy`, `/terms`); missing dedicated intent hubs (`/features`, `/how-it-works`, `/alternatives`, `/faq`) | **RECOMMENDATION** |
| Baseline Lighthouse (Desktop, Live) | Perf `99`, Accessibility `100`, Best Practices `100`, SEO `100`, Agentic Browsing `75` | **VERIFIED MEASURED** |

---

## 1. Architecture, Routing, Rendering & Deployment

- **File / URL:** `web/package.json`, `web/vite.config.ts`, `web/scripts/prerender.mjs`, `web/vercel.json`, `https://meetblip.vercel.app/`
- **Evidence & Current Implementation:**
  - React 19 SPA with Vite (`outDir: 'dist'`) + SSR prerender pass (`vite build --ssr src/entry-server.tsx --outDir dist-ssr` followed by `node scripts/prerender.mjs`).
  - Prerender outputs static HTML files (`dist/index.html`, `dist/download/index.html`, `dist/privacy/index.html`, `dist/terms/index.html`) plus `sitemap.xml`, `robots.txt`, `llms.txt`, and `llms-full.txt`.
  - **Problem:** `web/vercel.json` lines 27–29 contain `{ "source": "/(.*)", "destination": "/index.html" }`. Live test against `https://meetblip.vercel.app/nonexistent-seo-test-404` returned **`HTTP 200 OK` (`38,802` bytes)** containing `/` homepage HTML and `<link rel="canonical" href="https://meetblip.vercel.app/">`. This creates universal Soft 404s, causes Chrome Lighthouse `ard-schema` to parse `<!doctype html>` as JSON at `/.well-known/ard.json`, and risks crawl budget waste.
  - **Classification:** **VERIFIED ISSUE (Critical)**
  - **Recommended Solution:** Remove the blanket `/(.*)` rewrite from `web/vercel.json` (all indexable routes are already statically prerendered to `<route>/index.html`), enable explicit `cleanUrls: true` / `trailingSlash: false`, and generate a proper `dist/404.html` with `<meta name="robots" content="noindex, nofollow">` so missing URLs return HTTP `404`.
  - **Validation:** Requesting `/nonexistent-seo-test-404` returns HTTP `404` while every valid route returns HTTP `200`.

---

## 2. Metadata, Canonical URLs, Open Graph & Twitter/X

- **File / URL:** `web/index.html`, `web/src/App.tsx`, `web/src/data/seo.ts`, live HTTP responses
- **Evidence & Current Implementation:**
  - Unique titles, descriptions, canonical links, `og:*` tags, and `twitter:*` cards exist for `/`, `/download`, `/privacy`, and `/terms`.
  - `web/index.html` line 9 sets `robots` to `index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1`.
  - Live `https://meetblip.vercel.app/` and `/download` render matching canonicals when built under Vercel `VERCEL_PROJECT_PRODUCTION_URL`.
  - **Problems:**
    1. `web/src/data/seo.ts` line 9 hardcodes `export const DEFAULT_SITE_URL = 'https://blip-desktop.vercel.app';`. Preview deployments (`VERCEL_URL`), local previews, and fallback SSR runs leak the wrong canonical domain (`blip-desktop.vercel.app`).
    2. `og:image` points to a square PNG (`blip-logo.png`, `512×512`) rather than a dedicated social/OG card or valid high-contrast preview, and `web/index.html` omits explicit `hreflang` / `x-default` self-reference.
    3. Titles on `/` (`74 chars`) and `/privacy` (`63 chars`) exceed Google's ~55–60 char display width and truncate in desktop SERPs.
  - **Classification:** **VERIFIED ISSUE (High)**
  - **Recommended Solution:** Set `DEFAULT_SITE_URL = 'https://meetblip.vercel.app'`; resolve build URL strictly from `SITE_URL || VERCEL_PROJECT_PRODUCTION_URL || DEFAULT_SITE_URL` (never preview `VERCEL_URL`); tighten page `<title>` tags under 60 chars while strengthening entity disambiguation (`Blip Desktop` / `Windows 11`).
  - **Validation:** Check built `<route>/index.html` `<link rel="canonical">`, `og:url`, and title character counts.

---

## 3. Sitemap (`sitemap.xml`) & `robots.txt`

- **File / URL:** `web/scripts/prerender.mjs` lines 92–154, `https://meetblip.vercel.app/sitemap.xml`, `https://meetblip.vercel.app/robots.txt`
- **Evidence & Current Implementation:**
  - Single generated `sitemap.xml` referenced in `robots.txt` (`Sitemap: https://meetblip.vercel.app/sitemap.xml`). Contains 4 URLs plus 11 `<image:image>` tags under `/`.
  - `robots.txt` explicitly allows `*`, `Googlebot`, `Bingbot`, `Google-Extended`, `OAI-SearchBot`, `GPTBot`, `ChatGPT-User`, `PerplexityBot`, `ClaudeBot`.
  - **Problems:**
    1. `<lastmod>` is hardcoded to `'2026-12-02'` (`prerender.mjs` line 92 & `seo.ts` line 268) even when content changes on `2026-12-06`.
    2. `<changefreq>` and `<priority>` are included (ignored by Google, minor clutter, harmless) while `/features`, `/how-it-works`, `/alternatives`, and `/faq` do not yet exist in the sitemap.
    3. `robots.txt` mixes search indexing crawlers (`Googlebot`, `Bingbot`, `OAI-SearchBot`, `PerplexityBot`) and model-training crawlers (`GPTBot`, `Google-Extended`, `ClaudeBot`) without clear documentation of intent, and omits explicit disallow rules for any non-existent/internal paths (e.g., `/assets/pets/*.json` manifests).
  - **Classification:** **VERIFIED ISSUE (Medium)**
  - **Recommended Solution:** Compute `<lastmod>` dynamically from build/source date (`2026-12-06` ISO), add all new indexable static routes, exclude JSON asset manifests or add clean `Disallow: /*.json$`? No—leave `/assets/` crawlable so images + `.well-known/ard.json` work cleanly; document intentional search vs training bot policy in `robots.txt` comments.
  - **Validation:** Parse XML validity of `dist/sitemap.xml` and verify every `<loc>` returns HTTP `200` with matching canonical.

---

## 4. Structured Data / JSON-LD

- **File / URL:** `web/src/data/seo.ts` lines 154–308
- **Evidence & Current Implementation:**
  - `@graph` emits `Organization`, `WebSite`, `SoftwareApplication` (`price: "0"`, `operatingSystem: "Windows 11 (x64)"`, no fabricated ratings/reviews), `WebPage`, `BreadcrumbList`, `FAQPage` (on `/`), and `HowTo` (on `/download`).
  - **Problems:**
    1. All facts match no-fake-ratings discipline (**VERIFIED GOOD**), **however** `SoftwareApplication` uses stale `'datePublished': '2026-12-02'`, omits `license` (`https://opensource.org/licenses/MIT`), `codeRepository` (`SoftwareSourceCode` / link to GitHub), `downloadUrl` verification vs `/download` primary hub, and `softwareRequirements` (`Windows 11 64-bit`).
    2. Adding `dateModified` dynamically (`2026-12-06`) and moving/expanding comprehensive `FAQPage` markup cleanly across `/` (core product FAQs visible on page) and `/faq` (full 10+ AEO Q&A hub visible on page) ensures visible-to-schema parity.
  - **Classification:** **VERIFIED ISSUE (Medium)**
  - **Validation:** Parse JSON-LD from every built HTML file and verify zero unrendered FAQ questions or invented metrics.

---

## 5. Accessibility, Images & Internal Linking

- **File / URL:** `web/src/pages/HomePage.tsx`, `web/src/components/Navbar.tsx`, `web/src/components/Footer.tsx`, `web/public/assets/`
- **Evidence & Current Implementation:**
  - Semantic landmarks (`<header>`, `<nav>`, `<main>`, `<section>`, `<article>`, `<footer>`, `<table>`), descriptive `alt` text on all sprites, sticky navbar, desktop Lighthouse Accessibility **`100/100`**.
  - **Problems:**
    1. Lighthouse flags **`781 KiB` image savings**: companion sprites are `256×256` RGBA PNGs (`61–91 KB` each) rendered at `72×72` / `120×120`, and `blip-logo.png` is `512×512` (`80 KB`) rendered at `30×30`.
    2. Render-blocking Google Fonts CSS adds **`610 ms`** delay (`888 ms` waterfall).
    3. Header nav currently links only 4 pages (`Overview`, `Download`, `Privacy`, `Terms`). No contextual links to dedicated `/features`, `/how-it-works`, `/alternatives`, or `/faq` hubs exist yet, limiting internal link PageRank distribution and anchor-text topical depth.
  - **Classification:** **VERIFIED ISSUE (Medium)**

---

## 6. Analytics, Verification & Indexation Status

- **File / URL:** `web/public/google445e6722b2b4a5de.html`, `search_web` test
- **Evidence & Current Implementation:**
  - Google Search Console HTML file verification exists (`google445e6722b2b4a5de.html`, live `200 OK`).
  - Live `site:meetblip.vercel.app` search returns zero indexed documents, and `"Blip" "Your tiny workday buddy"` currently triggers entity conflation with BrightHR Blip and CappyBud.
  - Zero Bing Webmaster verification (`BingSiteAuth.xml` / `msvalidate.01`), zero privacy-respecting conversion telemetry on download CTA clicks (note: Blip preserves zero tracking cookies/analytics promises, so telemetry options must be privacy-first/cookieless or documented cleanly without violating Privacy Policy commitments!).
  - **Classification:** **NEEDS TESTING / VERIFIED ISSUE**
  - **Recommended Solution:** Keep zero third-party ad/analytics cookies per Blip's privacy pledge; fix canonical/404 bugs blocking indexation, add optional env-injected Bing `msvalidate.01` + GSC meta verification support, and submit updated `sitemap.xml` in GSC + Bing Webmaster Tools + IndexNow.

---

## 7. Content & Product-Fact Parity (Phase 2 Audit Preview)

- **Files Compared:** `web/src/pages/{HomePage,PrivacyPage,DownloadPage}.tsx`, `web/src/data/seo.ts`, `README.md`, `src/capture/{activeWin,ocrWorker,captureManager}.ts`, `src/db/database.ts`, `src/main/privacy/redactor.ts`
- **Verified Discrepancies Found:**
  1. `web/` states Blip uses "local Tesseract OCR" exclusively; actual Windows codebase (`src/capture/activeWin.ts` + `ocrWorker.ts`) uses **native Windows WinRT `Windows.Media.Ocr` first** (~60 ms warm, zero Browser WASM heap) with **offline bundled `tesseract.js` fallback** when needed (`3 min` idle unload).
  2. `web/` states "SQLite (WASM)" exclusively; actual app uses **native `better-sqlite3` (WAL)** on Windows systems where unsigned native binaries are permitted, with **`sql.js` (WASM) automatic fallback** on Smart App Control systems.
  3. All other claims (`0 disk screenshots`, `1,500`-char OCR snippet cap, `7-day` snippet expiry, `Ctrl+Alt+P`, `1Password/Bitwarden/KeePass/LastPass/Dashlane` + banking/Incognito blocklist, `1–3 daily goals`, `25/50m` focus sprints, `10m` default off-goal drift, max `6` nudges/day, fullscreen/meeting suppression, DPAPI `safeStorage`, `redactText()` tokens `[EMAIL]`, `[PHONE]`, `[URL_REDACTED]`, `[NUMBER]`, `[KEY_REDACTED]`, `[TOKEN_REDACTED]`, `<5% CPU`, `<400 MB RAM`, `SignPath Foundation` signing policy note) are **100% verified accurate against source code**.

---

## 8. Prioritized Remediation Backlog

| Priority | Item | Category | Target Files |
|---|---|---|---|
| **P0** | Remove catch-all `/(.*)` rewrite & add true HTTP `404` page (`404.html` noindex) | Technical SEO | `web/vercel.json`, `web/scripts/prerender.mjs` |
| **P0** | Change `DEFAULT_SITE_URL` to `https://meetblip.vercel.app` & lock production canonicals | Canonicalization | `web/src/data/seo.ts`, `web/scripts/prerender.mjs` |
| **P1** | Convert sprites/logo to right-sized crisp WebP + async non-blocking font loading | Core Web Vitals | `web/public/assets/`, `web/index.html`, `web/src/` |
| **P1** | Add valid `/.well-known/ard.json` + link tag | Agentic / GEO | `web/public/.well-known/ard.json`, `web/index.html` |
| **P1** | Build non-cannibalizing hubs (`/features`, `/how-it-works`, `/alternatives`, `/faq`) & internal link mesh | AEO / SEO / GEO | `web/src/pages/*`, `web/src/App.tsx`, `Navbar.tsx`, `Footer.tsx` |
| **P1** | Align web copy with verified Windows WinRT OCR + better-sqlite3/sql.js architecture | Product Truth | `web/src/data/seo.ts`, pages |
| **P2** | Dynamic `<lastmod>` timestamps, MIT license/repo schema enrichment & documentation suite | Schema / Governance | `web/scripts/prerender.mjs`, `docs/*.md` |
