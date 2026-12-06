# Blip — Phase 3 Keyword-to-URL Mapping & Anti-Cannibalization Matrix

> **Rule:** Every target keyword cluster maps to **one primary canonical landing page**. Secondary mentions on other routes link back to the primary owner using descriptive anchor text.

---

## Canonical Route Architecture & Primary Keyword Assignments

| Route | Search Intent | Primary Head / Core Keywords | Secondary / Long-Tail Keywords | Schema Types |
|---|---|---|---|---|
| `/` | Brand + Overview + Commercial Entry | `AI desktop companion`, `Blip desktop companion`, `desktop focus assistant` | `Windows 11 productivity app`, `desktop pixel pet`, `privacy-first productivity software` | `Organization`, `WebSite`, `SoftwareApplication`, `WebPage` |
| `/features` | Capability & Workflow Exploration | `AI focus tracking software`, `productivity drift detection`, `focus sprint desktop app` | `desktop pixel pet`, `AI-powered daily productivity summary`, `workday activity analysis` | `WebPage`, `BreadcrumbList`, `SoftwareApplication` |
| `/how-it-works` | Technical Trust & Privacy Verification | `local OCR productivity tracker`, `privacy-first screen activity tracker`, `productivity tracker without screenshot uploads` | `offline productivity tracker`, `private computer activity monitoring`, `offline AI desktop assistant`, `Windows DPAPI PII redaction` | `TechArticle` / `WebPage`, `BreadcrumbList` |
| `/alternatives` | High-Intent Competitor Comparison | `RescueTime alternatives`, `Rize alternatives`, `ActivityWatch alternatives` | `Timeular alternatives`, `ManicTime alternatives`, `Windows productivity tracker alternatives` | `WebPage`, `BreadcrumbList` (verified table data) |
| `/faq` | Direct Answers / AEO Hub | `What is Blip`, `Does Blip upload screenshots`, `Can Blip work offline` | `Does Blip require an API key`, `How does local OCR work`, `How is Blip different from RescueTime` | `FAQPage`, `WebPage`, `BreadcrumbList` |
| `/download` | Transactional Installation | `Download Blip`, `Blip Setup 1.0.0.exe`, `Windows 11 focus tracker download` | `open source Windows productivity app`, `run Blip from source` | `SoftwareApplication`, `HowTo`, `BreadcrumbList` |
| `/privacy` | Compliance & Data Handling Policy | `Blip privacy policy`, `RAM-only OCR privacy policy` | `local SQLite activity log retention`, `delete Blip user data` | `WebPage`, `BreadcrumbList` |
| `/terms` | Open-Source & BYO Key Terms | `Blip terms of service`, `MIT license` | `bring your own Groq Gemini key terms` | `WebPage`, `BreadcrumbList` |

---

## Cannibalization Safeguards

1. **Comparison vs. Homepage:** `/` retains only a concise summary teaser linking directly to `/alternatives` for full side-by-side analysis of RescueTime, Rize, ActivityWatch, Timeular, and ManicTime—preventing `/` and `/alternatives` from competing on `"RescueTime alternatives"`.
2. **FAQ Consolidation:** `/faq` owns `FAQPage` rich-result schema with the complete 12-question AEO set; `/` focuses on brand & overview with a compact CTA block pointing to `/faq` (or keeps only 3–4 non-duplicated quick answers without splitting `FAQPage` authority across two URLs!). *Implementation choice: put canonical `FAQPage` schema strictly on `/faq` and link clearly from `/`, `/features`, and `/how-it-works`.*
3. **Architecture vs. Policy:** `/how-it-works` explains **engineering mechanics** (WinRT `Windows.Media.Ocr` -> Tesseract fallback -> `redactText()` -> SQLite), targeting developer & technical search queries (`"local OCR productivity tracker"`), while `/privacy` strictly covers **legal commitments, blocklists, retention (`7d` OCR expiry), and data deletion**.
