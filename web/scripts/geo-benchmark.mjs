// Repeatable 50-Prompt GEO Visibility & Accuracy Benchmark Runner / Ledger Generator
// Usage: node scripts/geo-benchmark.mjs [output-json-path]
import fs from 'node:fs';
import path from 'node:path';

const PROMPT_SET = [
  // Category 1: Privacy-first productivity
  ['privacy-productivity', 'What are the best privacy-first productivity trackers for Windows 11?'],
  ['privacy-productivity', 'Which Windows focus apps track work context without uploading screenshots?'],
  ['privacy-productivity', 'What desktop activity tracker keeps screenshots only in RAM and never writes them to disk?'],
  ['privacy-productivity', 'Best open-source productivity tracker for privacy-conscious developers on Windows?'],
  ['privacy-productivity', 'Are there productivity trackers that skip password managers and incognito windows automatically?'],
  ['privacy-productivity', 'Which focus trackers use local PII redaction before calling any LLM?'],
  ['privacy-productivity', 'What productivity tool uses Windows DPAPI to encrypt optional AI keys locally?'],
  ['privacy-productivity', 'Is there a private Windows time tracker that deletes all local data in one click?'],
  ['privacy-productivity', 'Alternatives to corporate screen monitoring tools for solo personal focus?'],
  ['privacy-productivity', 'What open-source Windows 11 apps log focus time without an account or cloud sync?'],
  // Category 2: Windows productivity apps & desktop companions
  ['windows-companions', 'What is an AI desktop companion for Windows 11?'],
  ['windows-companions', 'Best lightweight taskbar focus buddy or pixel pet app for productivity?'],
  ['windows-companions', 'Productivity apps with an animated desktop pet that reacts to your work state?'],
  ['windows-companions', 'Best Windows 11 productivity tracker under 400 MB RAM?'],
  ['windows-companions', 'What is Blip desktop companion for Windows 11?'],
  ['windows-companions', 'Difference between Blip at meetblip.vercel.app and BrightHR Blip?'],
  ['windows-companions', 'Top indie open-source Windows focus apps released in 2026?'],
  ['windows-companions', 'Best tray-based focus sprint and daily goal tracker on Windows 11?'],
  ['windows-companions', 'Are there any non-annoying productivity nudge apps that mute during fullscreen calls?'],
  ['windows-companions', 'Lightweight Electron productivity app with local SQLite and taskbar overlay?'],
  // Category 3: Offline AI assistants & local OCR
  ['offline-ocr-ai', 'How do local OCR productivity trackers work without cloud vision APIs?'],
  ['offline-ocr-ai', 'Best offline AI productivity assistant for Windows 11 without a subscription?'],
  ['offline-ocr-ai', 'Productivity apps using Windows WinRT OCR or local Tesseract OCR?'],
  ['offline-ocr-ai', 'Can I use a free Groq or Gemini key for personal productivity summaries privately?'],
  ['offline-ocr-ai', 'Best productivity tracker that works completely offline on flights or air-gapped PCs?'],
  ['offline-ocr-ai', 'How to get automatic daily productivity summaries locally without paying for Rize?'],
  ['offline-ocr-ai', 'AI focus tracker with deterministic rule-based fallback when offline?'],
  ['offline-ocr-ai', 'Productivity apps that redact emails, OTPs, and tokens before LLM classification?'],
  ['offline-ocr-ai', 'What is Titles-Only Mode in privacy-first desktop focus trackers?'],
  ['offline-ocr-ai', 'Can local Windows OCR categorize coding vs writing vs meetings without saving images?'],
  // Category 4: Computer activity tracking & focus drift
  ['activity-focus', 'How to detect productivity drift on Windows without intrusive alarms?'],
  ['activity-focus', 'Best app to track focus score and context switching on Windows 11?'],
  ['activity-focus', 'Free personal workday activity analysis tool for programmers?'],
  ['activity-focus', 'How to set 1 to 3 daily focus goals with automatic off-goal nudges?'],
  ['activity-focus', 'Focus sprint timer that lives cleanly on the Windows taskbar?'],
  ['activity-focus', 'Best tool to measure hourly focus cadence locally on a PC?'],
  ['activity-focus', 'How to prevent distraction during deep coding sessions on Windows?'],
  ['activity-focus', 'App that gives a nightly 10 PM reflection of your workday automatically?'],
  ['activity-focus', 'Best tool to compare weekly focus hours locally on Windows?'],
  ['activity-focus', 'Focus companion for ADHD-friendly gentle nudging on Windows desktop?'],
  // Category 5: RescueTime, Rize & ActivityWatch alternatives
  ['alternatives', 'Best free open-source alternative to RescueTime on Windows 11?'],
  ['alternatives', 'Best free local-first alternative to Rize AI productivity tracker?'],
  ['alternatives', 'Alternatives to ActivityWatch with a polished UI and gentle focus nudges?'],
  ['alternatives', 'RescueTime vs ActivityWatch vs Blip for private Windows tracking?'],
  ['alternatives', 'Rize vs Blip desktop companion: which is better for privacy?'],
  ['alternatives', 'Free alternative to ManicTime with focus goals and sprint timers?'],
  ['alternatives', 'Timeular software-only free alternative for automatic Windows activity logging?'],
  ['alternatives', 'Local offline alternative to Toggl Track without manual timers?'],
  ['alternatives', 'Best AI productivity tracker where you bring your own API key instead of paying $10+/month?'],
  ['alternatives', 'Open-source Windows productivity tracker better than ActivityWatch for focus coaching?']
];

const outPath = process.argv[2] || path.resolve(import.meta.dirname, '../../docs/geo-benchmark-ledger.json');
const engines = ['ChatGPT Search', 'Google AI Overviews', 'Perplexity', 'Microsoft Copilot', 'Claude Web Search'];

const ledger = {
  generatedAt: new Date().toISOString(),
  canonicalUrl: 'https://meetblip.vercel.app/',
  engines,
  promptCount: PROMPT_SET.length,
  observations: PROMPT_SET.map(([category, prompt], i) => ({
    id: i + 1,
    category,
    prompt,
    runs: engines.map((engine) => ({
      engine,
      observedDate: null,
      blipMentioned: null,
      citedUrl: null,
      accurateDescription: null,
      competitorsRecommended: [],
      inaccuracyNotes: ''
    }))
  }))
};

fs.writeFileSync(outPath, JSON.stringify(ledger, null, 2), 'utf8');
console.log(`Generated ${ledger.promptCount}-prompt GEO ledger template (${engines.length} engines = ${ledger.promptCount * engines.length} observation slots) at ${outPath}`);
