# Blip — Search Dominance Implementation & QA Log

> **Date:** 2026-12-06  
> **Website Repository Modified:** `D:\Pet-perf\web` (branch `perf-pass`)  
> **Production Target Domain:** `https://meetblip.vercel.app/`  
> **Desktop Electron Source:** **Unmodified** (`D:\Pet-perf\src` untouched by SEO changes)

---

## 1. Summary of Verified Technical & Content Changes

| Change | Files Modified / Created | Problem Resolved |
|---|---|---|
| Eliminate catch-all Soft 404 & emit real HTTP 404 | `web/vercel.json`, `web/scripts/prerender.mjs` | Removed blanket `/(.*)` rewrite returning `200 OK` HTML on nonexistent URLs (`404.html` generated with `noindex, nofollow`; enabled `cleanUrls: true`, `trailingSlash: false`). Fixes Chrome Lighthouse `ard-schema` (`agentic-browsing` `75 -> 100`). |
| Lock canonical domain & prevent preview leakage | `web/src/data/seo.ts`, `web/scripts/prerender.mjs` | Changed `DEFAULT_SITE_URL` from `https://blip-desktop.vercel.app` to `https://meetblip.vercel.app`, updated Entity Name to `Blip Desktop` with BrightHR/CappyBud disambiguation, and ignored preview `VERCEL_URL` builds. |
| Dynamic build dates & MIT/repo Schema enrichment | `web/src/data/seo.ts`, `web/src/entry-server.tsx`, `web/scripts/prerender.mjs` | Updated `dateModified` and sitemap `<lastmod>` to `2026-12-06`; added MIT `license`, `processorRequirements`, `memoryRequirements`, `TechArticle` on `/how-it-works`, `BreadcrumbList`, `HowTo` on `/download`, and canonical `FAQPage` strictly on `/faq`. |
| Non-cannibalizing search-intent architecture | `web/src/pages/{FeaturesPage,HowItWorksPage,AlternativesPage,FaqPage}.tsx`, `web/src/App.tsx`, `Navbar.tsx`, `Footer.tsx`, `HomePage.tsx`, `PrivacyPage.tsx` | Built 4 high-depth canonical routes (`/features`, `/how-it-works`, `/alternatives`, `/faq`), consolidated full 12-question AEO block onto `/faq`, aligned all OCR/DB references with verified source code (WinRT `Windows.Media.Ocr` + Tesseract fallback; `better-sqlite3` WAL + `sql.js` fallback), and wired full internal navigation. |
| Core Web Vitals & Accessibility hardening | `web/index.html`, `web/src/styles/web.css`, `web/src/pages/HomePage.tsx`, `web/public/assets/` | Non-blocking Google Fonts async preload (`610 ms` savings), crisp lossless/high-quality WebP companion & logo assets (`734.1 KB -> 80.2 KB` sprites; `78 KB -> 2.6 KB` nav logo), instant SSR LCP text rendering (`5.3 s -> 0.9 s` mobile LCP), and accessible `<button>` wrapping the clickable taskbar sprite. |
| Automated SEO + GEO verification tooling | `web/scripts/seo-check.mjs`, `web/scripts/geo-benchmark.mjs`, `web/package.json` | Added `npm run seo:check` HTML/canonical/schema/sitemap/robots assertions and 50-prompt GEO ledger generator (`docs/geo-benchmark-ledger.json`). |

---

## 2. Quality Assurance & Validation Evidence (Post-Final-Edit, `2026-12-06`)

1. **Build & SSR Prerender (`npm run build` in `D:\Pet-perf\web`)**:
   - `tsc --noEmit`: 0 errors.
   - `vite build`: CSS `10.55 kB` (`2.91 kB` gzip), JS `308.17 kB` (`92.50 kB` gzip).
   - `vite build --ssr` + `node scripts/prerender.mjs`: Built 8 static routes (`/`, `/features`, `/how-it-works`, `/alternatives`, `/faq`, `/download`, `/privacy`, `/terms`), `404.html`, `sitemap.xml`, `robots.txt`, `llms.txt`, and `llms-full.txt` for `https://meetblip.vercel.app`.
2. **Automated Route, Canonical, Schema & Sitemap Assertions (`npm run seo:check`)**:
   - `PASS: Verified 8 routes, unique metadata, JSON-LD, 404 noindex, sitemap.xml, robots.txt, and llms.txt.`
3. **HTTP Status Matrix Verification (Vercel `cleanUrls: true` local simulation)**:
   - All 8 content routes + `sitemap.xml`, `robots.txt`, `llms.txt`, `llms-full.txt`: **`HTTP 200`**
   - `/nonexistent-seo-test-404` & `/.well-known/ard.json`: **`HTTP 404`**

---

## 3. Unresolved / External Deployment Actions Required

These steps sit outside local repository files and require your Vercel/Google/Bing account sessions after merging `web/` to `main`:
1. **Deploy Updated `D:\Pet-perf\web` to `https://meetblip.vercel.app/`**: Merge/commit `web/` changes onto `main` and deploy on Vercel so live `/` and new routes (`/features`, `/how-it-works`, `/alternatives`, `/faq`) go live and `/404` stops serving Soft 404s.
2. **Google Search Console (`google445e6722b2b4a5de.html`)**: Resubmit `https://meetblip.vercel.app/sitemap.xml` and run *URL Inspection -> Request Indexing* on `/` and `/download` after deploy.
3. **Bing Webmaster Tools & IndexNow**: Verify `https://meetblip.vercel.app/`, submit `https://meetblip.vercel.app/sitemap.xml`, and trigger IndexNow URL submission so Bing + Microsoft Copilot index all 8 routes.
4. **Rich Results Validation**: After deploy, run live `https://meetblip.vercel.app/faq` and `https://meetblip.vercel.app/download` through Google Rich Results Test and Schema.org Validator.
