# Blip — Phase 5 Answer Engine Optimization (AEO) Strategy

> **Objective:** Structure direct, self-contained, source-verified answers so search engines and answer engines (Google AI Overviews, Bing Copilot, Perplexity, ChatGPT Search) extract accurate product explanations cleanly—without promises of featured snippets or rich results.

---

## Core Answer Architecture Rules

1. **Question-as-Heading (`<h2>`):** Use exact natural-language user questions as HTML headings inside `<section>` / `<article>` blocks on `/faq` (`D:\Pet-perf\web\src\pages\FaqPage.tsx`).
2. **Answer-First Lead Paragraph (35–55 Words):** Start every answer block immediately with a direct, standalone sentence that makes full sense if quoted out of context.
3. **Supporting Technical Evidence:** Follow the direct lead with verifiable facts (`Windows.Media.Ocr` WinRT + `tesseract.js` fallback, `redactText()` tokens, `better-sqlite3` / `sql.js` local DB, `%APPDATA%\blip`).
4. **Strict Parity with `FAQPage` JSON-LD:** Every `Question`/`AcceptedAnswer` emitted in JSON-LD on `/faq` appears verbatim on the visible page HTML.

---

## Canonical Verified Answers (12 Questions Mapped to `/faq`)

1. **What is Blip?**  
   Lead: *"Blip is a privacy-first AI desktop companion for Windows 11 that helps users understand their computer activity, maintain focus, detect productivity drift, and review their workday through an interactive pixel companion."*  
2. **How does Blip track productivity?**  
   Lead: *"Blip polls the active foreground window metadata every 5 seconds locally on Windows 11 and categorizes workflow time using deterministic app/URL rules, cached labels, and optional short context extraction—never keystroke logging."*
3. **Does Blip upload or save screenshots to disk?**  
   Lead: *"No. Blip never writes screenshot files to your hard drive and never uploads images to any server; downscaled frames stay strictly in RAM for immediate text extraction and are discarded."*
4. **Can Blip work without an internet connection?**  
   Lead: *"Yes. Blip operates 100% offline out of the box using built-in deterministic categorization rules, a local SQLite classification cache, local focus drift rules, and code-generated nightly summary templates."*
5. **Does Blip require an AI API key?**  
   Lead: *"No API key is required. Optional Groq or Google Gemini API keys only enhance uncategorized batch labeling and natural-language nightly summaries, and are encrypted locally with Windows DPAPI (`safeStorage`)."*
6. **How does Blip's local OCR work?**  
   Lead: *"On Windows 11, Blip runs native inbox Windows WinRT OCR (`Windows.Media.Ocr`) directly over in-memory window captures, falling back to offline bundled Tesseract OCR only when needed."*
7. **How does Blip protect banking pages, passwords, and sensitive data?**  
   Lead: *"Blip skips capture and database logging entirely for Private/Incognito browsers, password managers (1Password, Bitwarden, KeePass, LastPass, Dashlane), banking keywords, lock/UAC screens, custom blocklist rules, and `Ctrl+Alt+P` manual pause."*
8. **What data is sent if I connect a Groq or Gemini API key?**  
   Lead: *"Images are never sent; only locally redacted text (`[EMAIL]`, `[PHONE]`, `[URL_REDACTED]`, `[NUMBER]`, `[KEY_REDACTED]`, `[TOKEN_REDACTED]`) leaves the PC—unless Titles-Only Mode is active (which omits OCR text) or no key is set (zero outbound traffic)."*
9. **Is Blip available only for Windows 11?**  
   Lead: *"Blip officially targets Windows 11 (x64) with installer packaging (`Blip Setup 1.0.0.exe`) and Windows-native APIs (`safeStorage` DPAPI, taskbar work-area docking, and WinRT OCR)."*
10. **How does Blip compare with RescueTime and Rize?**  
    Lead: *"Unlike cloud subscription trackers such as RescueTime and Rize that sync window/URL logs to remote vendor servers for $10–$30/month, Blip is free, MIT open source, offline-capable, and keeps logs inside `%APPDATA%\\blip`."*
11. **What makes Blip different from ActivityWatch or corporate monitoring software?**  
    Lead: *"Unlike bossware, Blip belongs solely to the individual user with zero employer dashboard or stealth reporting; compared with ActivityWatch's raw data UI, Blip adds focus goals, gentle nudges, 25/50m sprints, and an interactive pixel buddy."*
12. **How much CPU, RAM, and disk storage does Blip use?**  
    Lead: *"Blip targets under 5% average background CPU and under 400 MB RAM, auto-clears stored OCR snippets after 7 days, and provides a one-click 'Delete all my data' control in Settings."*
