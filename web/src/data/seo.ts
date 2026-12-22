import type { WebRoute } from '../components/Navbar';
import { SHIPPED_RELEASES } from './changelog';
import {
  APP_VERSION,
  COMPANIONS,
  DIRECT_INSTALLER_URL,
  GITHUB_REPO_URL,
  INSTALLER_FILENAME,
  RELEASES_LATEST_URL
} from './companions';

export const DEFAULT_SITE_URL = 'https://meetblip.vercel.app';
export const BUILD_DATE = '2026-12-22';
export const ENTITY_NAME = 'MeetBlip (Blip Desktop)';
export const AUTHOR_NAME = 'Prit Patel';
export const AUTHOR_GITHUB_URL = 'https://github.com/pritpatel2412';
export const LICENSE_URL = `${GITHUB_REPO_URL}/blob/main/LICENSE`;

export const DISAMBIGUATION_STATEMENT =
  'MeetBlip (Blip Desktop) is an open-source, privacy-first AI focus companion for Windows 11 developed by Prit Patel. It is unrelated to the Blip file-transfer app (blip.net), Blip conversational AI (blip.ai), Blip AI dictation (blipai.app), or Salesforce\u2019s BLIP vision-language model.';

export const CANONICAL_PRODUCT_DESCRIPTION =
  'MeetBlip (Blip Desktop) is a free, open-source, local-first AI focus companion and pixel desktop pet for Windows 11 that classifies work locally, detects goal drift gently, runs RAM-only OCR, and generates nightly reflections without saving screenshots to disk.';

export function normalizeSiteUrl(raw?: string): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  return trimmed || DEFAULT_SITE_URL;
}

export interface RouteSeoMeta {
  route: WebRoute;
  label: string;
  parentRoute?: WebRoute;
  title: string;
  description: string;
  ogType: 'website' | 'article';
  changefreq: 'weekly' | 'monthly';
  priority: string;
}

export const ROUTE_SEO: Record<WebRoute, RouteSeoMeta> = {
  '/': {
    route: '/',
    label: 'Overview',
    title: 'MeetBlip (Blip Desktop) — Open-Source, Privacy-First AI Focus Companion for Windows 11',
    description:
      'MeetBlip (Blip Desktop) is an open-source, local-first AI focus companion for Windows 11 with generative OpenUI nightly recaps, Day Replay, and RAM-only OCR.',
    ogType: 'website',
    changefreq: 'weekly',
    priority: '1.0'
  },
  '/features': {
    route: '/features',
    label: 'Features',
    title: 'Features — OpenUI Nightly Recap, Day Replay & 10 Pixel Pets | MeetBlip (Blip Desktop)',
    description:
      'Explore MeetBlip (Blip Desktop) v1.0.9 features: portable Windows build, redacted bug-report diagnostics, taskbar progress, keyboard shortcuts, OpenUI nightly recaps, and Day Replay.',
    ogType: 'website',
    changefreq: 'weekly',
    priority: '0.9'
  },
  '/architecture': {
    route: '/architecture',
    label: 'Architecture',
    title: 'Architecture & Open-Source Inspection — MeetBlip (Blip Desktop)',
    description:
      'Inspect MeetBlip (Blip Desktop) source architecture on Windows 11: Win32 window polling, RAM-only OCR, regex PII redaction, local SQLite, and MIT code links.',
    ogType: 'article',
    changefreq: 'monthly',
    priority: '0.9'
  },
  '/how-it-works': {
    route: '/how-it-works',
    label: 'How It Works',
    title: 'How MeetBlip (Blip Desktop) Works — RAM-Only OCR, Local Redaction & Offline Mode',
    description:
      'Step-by-step look at how MeetBlip (Blip Desktop) processes window context and WinRT OCR strictly in RAM, masks PII locally, and operates 100% offline.',
    ogType: 'article',
    changefreq: 'monthly',
    priority: '0.8'
  },
  '/privacy': {
    route: '/privacy',
    label: 'Privacy',
    title: 'Privacy & Local-First Security — MeetBlip (Blip Desktop)',
    description:
      'Does MeetBlip (Blip Desktop) save screenshots on disk? No. Inspect RAM-only WinRT/Tesseract OCR, blocklists, local redaction, DPAPI keys, and one-click wipe.',
    ogType: 'article',
    changefreq: 'monthly',
    priority: '0.9'
  },
  '/faq': {
    route: '/faq',
    label: 'FAQ',
    title: 'FAQ — MeetBlip (Blip Desktop) Local OCR, Disambiguation & Privacy',
    description:
      'Direct technical answers about MeetBlip (Blip Desktop): brand disambiguation, RAM-only OCR, offline rules, focus sprints, 10 pixel pets, and MIT source code.',
    ogType: 'website',
    changefreq: 'weekly',
    priority: '0.9'
  },
  '/alternatives': {
    route: '/alternatives',
    label: 'Alternatives',
    title: 'MeetBlip (Blip Desktop) vs RescueTime, ActivityWatch & ManicTime',
    description:
      'Compare MeetBlip (Blip Desktop) with RescueTime, Rize, ActivityWatch, and ManicTime across Windows 11 offline mode, RAM-only OCR, open source, and pricing.',
    ogType: 'website',
    changefreq: 'weekly',
    priority: '0.9'
  },
  '/compare/activitywatch': {
    route: '/compare/activitywatch',
    label: 'vs ActivityWatch',
    parentRoute: '/alternatives',
    title: 'MeetBlip (Blip Desktop) vs ActivityWatch — Windows 11 Comparison',
    description:
      'Compare MeetBlip (Blip Desktop) vs ActivityWatch on MIT vs MPL-2.0 open source, RAM-only OCR, focus coaching, pixel companions, and raw cross-platform logs.',
    ogType: 'article',
    changefreq: 'monthly',
    priority: '0.9'
  },
  '/compare/rescuetime': {
    route: '/compare/rescuetime',
    label: 'vs RescueTime',
    parentRoute: '/alternatives',
    title: 'MeetBlip (Blip Desktop) vs RescueTime — Local vs Cloud Focus Comparison',
    description:
      'Compare MeetBlip (Blip Desktop) vs RescueTime on Windows 11 local SQLite storage, MIT open-source licensing, RAM-only OCR privacy, AI summaries, and cost.',
    ogType: 'article',
    changefreq: 'monthly',
    priority: '0.9'
  },
  '/compare/manictime': {
    route: '/compare/manictime',
    label: 'vs ManicTime',
    parentRoute: '/alternatives',
    title: 'MeetBlip (Blip Desktop) vs ManicTime — Focus Companion vs Timesheets',
    description:
      'Compare MeetBlip (Blip Desktop) vs ManicTime for Windows 11: free MIT open-source focus sprints and RAM-only OCR vs commercial billable timesheets.',
    ogType: 'article',
    changefreq: 'monthly',
    priority: '0.9'
  },
  '/changelog': {
    route: '/changelog',
    label: 'Changelog',
    title: `Changelog (v1.0.0 – v${APP_VERSION}) — MeetBlip (Blip Desktop) Releases`,
    description:
      `Track every shipped release of MeetBlip (Blip Desktop) on Windows 11 from v1.0.0 to v${APP_VERSION}, including Year in Blips, WinRT OCR, UIA privacy shields, and auto-updates.`,
    ogType: 'website',
    changefreq: 'weekly',
    priority: '0.9'
  },
  '/download': {
    route: '/download',
    label: 'Download',
    title: `Download MeetBlip (Blip Desktop) v${APP_VERSION} for Windows 11 (.exe)`,
    description:
      `Download ${INSTALLER_FILENAME} for Windows 11 (x64) or run MeetBlip (Blip Desktop) from MIT open source on GitHub with under 5% CPU and 400 MB RAM budgets.`,
    ogType: 'website',
    changefreq: 'weekly',
    priority: '0.9'
  },
  '/terms': {
    route: '/terms',
    label: 'Terms of Service',
    title: 'Terms of Service — MeetBlip (Blip Desktop) (MIT Open Source)',
    description:
      'Terms of Service for MeetBlip (Blip Desktop) on Windows 11 covering free MIT open-source licensing, optional bring-your-own AI keys, and local data control.',
    ogType: 'article',
    changefreq: 'monthly',
    priority: '0.5'
  }
};

export interface FaqItem {
  id: string;
  question: string;
  directAnswer: string;
  details: string;
}

export const HOME_FAQ_COUNT = 7;

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'what-is-meetblip',
    question: 'What is MeetBlip (Blip Desktop)?',
    directAnswer:
      'MeetBlip (Blip Desktop) is a free, open-source, privacy-first AI focus companion for Windows 11 built by Prit Patel with Electron, TypeScript, React, and local SQLite. It keeps one of 10 animated pixel-art buddies anchored on your taskbar to track daily focus goals without storing screenshots on disk.',
    details:
      'Designed specifically for developers, writers, and students on 64-bit Windows 11, MeetBlip combines local foreground-window classification, RAM-only OCR, 25/50-minute focus sprints, and nightly workday reflections under a strict <5% CPU and <400 MB RAM budget.'
  },
  {
    id: 'meetblip-vs-other-blips',
    question: 'How is MeetBlip different from Blip file transfer (blip.net) or Salesforce BLIP?',
    directAnswer:
      'MeetBlip (Blip Desktop) is a Windows 11 focus companion and pixel desktop pet hosted at meetblip.vercel.app and github.com/pritpatel2412/Blip. It has no affiliation with Blip file sharing (blip.net), Blip conversational AI (blip.ai), Blip dictation (blipai.app), or Salesforce’s BLIP vision-language model.',
    details:
      'Because several unrelated commercial software tools and research models share the word “Blip,” MeetBlip (Blip Desktop) uses the full qualified entity name across documentation, structured schema metadata, and source releases for clear disambiguation.'
  },
  {
    id: 'save-screenshots-to-disk',
    question: 'Does Blip Desktop save screenshots to disk?',
    directAnswer:
      'No. MeetBlip (Blip Desktop) never writes screenshot image files to your hard drive and never uploads screenshots to any remote server. Downscaled screen frames stay strictly in volatile RAM just long enough for local OCR text extraction, then the image buffer is immediately dereferenced.',
    details:
      'Extracted OCR text snippets are capped at 1,500 characters in your local %APPDATA%\\blip SQLite database and automatically expire after 7 days—or can be switched off completely using Titles-Only Mode in Settings.'
  },
  {
    id: 'local-activity-classification',
    question: 'Can Blip Desktop classify activity locally without cloud tracking?',
    directAnswer:
      'Yes. MeetBlip (Blip Desktop) classifies foreground activity 100% locally and offline using deterministic rules in rules.json, up to 300 personal On-goal/Drift/Meeting overrides (with 10s Undo in Timeline and Day Replay), and a local SQLite cache—zero mandatory cloud tracking.',
    details:
      'Local rules categorize coding tools (VS Code, terminals, GitHub), writing, learning, communication, and meetings in milliseconds. Optional Groq keys are only used for unknown windows (capped at 30 per batch) or generative OpenUI nightly summaries.'
  },
  {
    id: 'focus-sprints-and-nightly-summaries',
    question: 'Does Blip Desktop include focus sprints, Day Replay, and OpenUI nightly recaps?',
    directAnswer:
      'Yes. MeetBlip (Blip Desktop) includes 25/50m focus sprints, a scrubbable Day Replay timeline with one-click corrections, and a lazy-loaded OpenUI Nightly Recap ("Blip Draws Your Day") grounded strictly to SQLite metrics—with offline templates, an Under the hood DSL inspector, and Share PNG.',
    details:
      'During active calls (detected via local Windows HKCU ConsentStore mic/camera session flags and window titles) or fullscreen apps, drift nudges suppress automatically and meetings count neutrally without hurting your Focus Score.'
  },
  {
    id: 'open-source-and-repo',
    question: 'Is Blip Desktop open source, and where is the source code?',
    directAnswer:
      'Yes. MeetBlip (Blip Desktop) is 100% free and MIT-licensed open-source software, with complete TypeScript, React, Electron, SQLite, and redaction source code published publicly at https://github.com/pritpatel2412/Blip for anyone to audit, build, or modify.',
    details:
      'Unlike proprietary commercial monitors, you can inspect src/capture/captureManager.ts, src/main/privacy/redactor.ts, src/db/database.ts, and the MIT LICENSE directly in the repository, or launch locally via npm install and npm start.'
  },
  {
    id: 'pixel-art-companions',
    question: 'What pixel-art desktop companions are included?',
    directAnswer:
      'MeetBlip (Blip Desktop) ships with 10 original transparent 256x256 pixel-art desktop companions across 80 custom poses (8 behavioral states each: idle, focused, thinking, celebrate, distracted, alert, sleepy, and sleeping) anchored cleanly onto the Windows 11 taskbar.',
    details:
      'Included companions are Mochi (Cat), Yuzu (Capybara), Pip (Axolotl), Boba (Milk Tea), Minty (Dragon), Blinky (Angel Eye), Bandit (Raccoon), Cosmo (Space Bear / Tardigrade), Spore (Glowshroom), and Sir Pickle (Knight). Press Ctrl+Alt+R anytime to reset pet position to the taskbar.'
  },
  {
    id: 'privacy-protection',
    question: 'How does MeetBlip protect banking pages, passwords, calls, and OpenUI output?',
    directAnswer:
      'MeetBlip (Blip Desktop) completely skips capture, OCR, and logging on Private/Incognito browsers, password managers, banking keywords, lock/UAC screens, and Ctrl+Alt+P pauses, while cropped non-browser OCR skipping never bypasses browser post-OCR scrubbing and OpenUI validates every component and number locally.',
    details:
      'Before optional cloud requests leave your PC, redactText() masks emails ([EMAIL]), phone numbers ([PHONE]), URL query strings ([URL_REDACTED]), API keys ([KEY_REDACTED]), JWTs ([TOKEN_REDACTED]), and 6+ digit numbers ([NUMBER]). Call awareness reads only local HKCU ConsentStore session flags (never audio or transcripts), and OpenUI blocks HTML, external links, non-whitelisted actions, and hallucinated numbers.'
  },
  {
    id: 'what-leaves-device',
    question: 'What data leaves the device when optional cloud AI is enabled?',
    directAnswer:
      'Zero bytes leave your PC without an API key. When you configure your own free Groq or Gemini key (encrypted via Windows DPAPI safeStorage), only locally redacted app/title/300-char snippets or numeric nightly daily aggregates leave your device—never images.',
    details:
      'You can verify the exact JSON payload last transmitted inside Settings -> Last Payload Inspection, enable Titles-Only Mode to omit OCR snippets completely, or remove keys anytime to revert to NullProvider offline templates.'
  },
  {
    id: 'windows-requirements-and-smartscreen',
    question: 'Why does Windows SmartScreen appear on the installer, and how do I verify it?',
    directAnswer:
      `MeetBlip (Blip Desktop) targets 64-bit Windows 11 via ${INSTALLER_FILENAME}. Current community installers built before SignPath Foundation code signing finishes may trigger Windows SmartScreen warnings because the binary signature is still pending.`,
    details:
      `You can inspect the repository source, click More info -> Run anyway on the GitHub Release executable (${INSTALLER_FILENAME}), or clone https://github.com/pritpatel2412/Blip and run npm install && npm start directly.`
  },
  {
    id: 'cpu-ram-retention',
    question: 'How much CPU and RAM does MeetBlip use, and how do I delete my data?',
    directAnswer:
      'MeetBlip (Blip Desktop) v1.0.9 is verified at 1.88% 30-minute soak avg CPU (0.94% short idle median), 302.1 MB soak avg RAM (+2.19 MB/hr, strictly under 400 MB), 4 ms p95 capture ticks, and 123/123 passing tests on Windows 11 Core i5-1335U, with automatic Battery Saver scaling, portable packaging, and 1-click full wipe.',
    details:
      'Storage runs on native better-sqlite3 in WAL mode (113 ms for 20k segment inserts, 0.8 ms timeline queries) with sql.js WASM fallback and 7-day OCR auto-expiry. Clicking Delete all my data erases all local segments, goals, summaries, rules, cache entries, and DPAPI-encrypted keys.'
  },
  {
    id: 'compare-alternatives-summary',
    question: 'How does MeetBlip compare with ActivityWatch, RescueTime, and ManicTime?',
    directAnswer:
      'MeetBlip (Blip Desktop) bridges the gap between raw local loggers like ActivityWatch and paid cloud monitors like RescueTime: it is MIT open-source and local-first like ActivityWatch, while adding Windows 11 focus coaching, 10 pixel pets, RAM-only OCR, and optional nightly reviews.',
    details:
      'ActivityWatch remains better for Linux/macOS multi-platform raw time buckets; RescueTime fits teams wanting cloud-synced cross-device dashboards; ManicTime suits commercial enterprise timesheet billing.'
  }
];

export interface ComparisonRow {
  feature: string;
  blip: string;
  cloudTrackers: string;
}

export const COMPARISON_ROWS: ComparisonRow[] = [
  {
    feature: 'Entity & Open Source',
    blip: 'MeetBlip (Blip Desktop) · Free MIT open source',
    cloudTrackers: 'Proprietary closed-source SaaS ($10–$30/mo)'
  },
  {
    feature: 'Screenshots & OCR',
    blip: 'Cropped WinRT + Tesseract OCR in RAM only, narrow desktop skip, 0 disk files',
    cloudTrackers: 'Cloud telemetry or periodic saved screenshots'
  },
  {
    feature: 'Offline Capability',
    blip: '100% offline rules, Day Replay, Year in Blips & OpenUI nightly templates',
    cloudTrackers: 'Requires cloud sync for AI categorization & recaps'
  },
  {
    feature: 'AI & PII Redaction',
    blip: 'Optional BYO Groq/Gemini key + redactText() + OpenUI AST/number validation',
    cloudTrackers: 'Vendor-hosted processing & server retention'
  },
  {
    feature: 'Database & Deletion',
    blip: 'Local %APPDATA%\\blip SQLite (better-sqlite3/WASM), 1-click wipe',
    cloudTrackers: 'Remote vendor cloud databases & account tickets'
  },
  {
    feature: 'Focus Companion UX',
    blip: '10 pixel taskbar buddies (80 poses) + call/fullscreen auto-mute',
    cloudTrackers: 'Web dashboards & notification popups'
  }
];

export interface CompetitorMatrixRow {
  dimension: string;
  blip: string;
  rescueTimeRize: string;
  activityWatch: string;
  manicTimeMemtime: string;
}

export const COMPETITOR_MATRIX: CompetitorMatrixRow[] = [
  {
    dimension: 'Primary Platform & License',
    blip: 'Windows 11 (x64) · Free MIT Open Source',
    rescueTimeRize: 'Cross-platform proprietary SaaS subscription',
    activityWatch: 'Cross-platform open source (MPL-2.0)',
    manicTimeMemtime: 'Windows local-first commercial software'
  },
  {
    dimension: 'Local-First Storage',
    blip: '100% local SQLite in %APPDATA%\\blip (no account required)',
    rescueTimeRize: 'Syncs window & URL telemetry to vendor cloud servers',
    activityWatch: '100% local event buckets on device',
    manicTimeMemtime: 'Local device database (optional cloud server sync)'
  },
  {
    dimension: 'Screenshot Handling',
    blip: 'Cropped WinRT/Tesseract OCR strictly in RAM; 0 disk files saved',
    rescueTimeRize: 'App/URL telemetry (no disk screenshots in RescueTime)',
    activityWatch: 'Window titles & browser extensions only (no OCR)',
    manicTimeMemtime: 'Optional saved screenshot files stored locally on disk'
  },
  {
    dimension: 'AI Focus Summaries',
    blip: 'Validated OpenUI nightly recaps + Day Replay & offline templates',
    rescueTimeRize: 'Paid cloud AI summaries (Rize) / rule reports',
    activityWatch: 'None built-in; raw timeline charts & manual rules',
    manicTimeMemtime: 'Automated timesheet tagging (commercial tiers)'
  },
  {
    dimension: 'Desktop Companion UI',
    blip: '10 pixel taskbar buddies (80 poses), ConsentStore call shield & sprints',
    rescueTimeRize: 'System tray icon + desktop alert banners',
    activityWatch: 'Local web browser dashboard & tray watcher menu',
    manicTimeMemtime: 'Multi-track desktop timeline & timesheet grid'
  }
];

export interface HeadToHeadRow {
  criterion: 'Platform' | 'Open Source' | 'Local-First Storage' | 'Screenshot Handling' | 'AI Focus Summaries' | 'Desktop Companion UI' | 'Pricing';
  meetBlip: string;
  competitor: string;
}

export interface HeadToHeadComparison {
  slug: 'activitywatch' | 'rescuetime' | 'manictime';
  route: WebRoute;
  competitorName: string;
  competitorUrl: string;
  heroEyebrow: string;
  h1: string;
  directAnswer: string;
  rows: HeadToHeadRow[];
  whenCompetitorWinsHeading: string;
  whenCompetitorWinsAnswer: string;
  whenCompetitorWinsBullets: string[];
  whenMeetBlipWinsHeading: string;
  whenMeetBlipWinsAnswer: string;
  whenMeetBlipWinsBullets: string[];
}

export const HEAD_TO_HEAD_COMPARISONS: Record<'activitywatch' | 'rescuetime' | 'manictime', HeadToHeadComparison> = {
  activitywatch: {
    slug: 'activitywatch',
    route: '/compare/activitywatch',
    competitorName: 'ActivityWatch',
    competitorUrl: 'https://activitywatch.net/',
    heroEyebrow: 'OPEN-SOURCE LOCAL FOCUS TRACKER COMPARISON',
    h1: 'MeetBlip (Blip Desktop) vs. ActivityWatch on Windows 11.',
    directAnswer:
      'Both MeetBlip (Blip Desktop) and ActivityWatch are free, open-source, local-first activity trackers with zero mandatory cloud accounts. MeetBlip specializes in Windows 11 with zero-config focus goals, 25/50m sprints, RAM-only WinRT OCR, nightly summaries, and 10 taskbar pixel buddies, whereas ActivityWatch excels at cross-platform raw time logging across Linux, macOS, and Windows.',
    rows: [
      {
        criterion: 'Platform',
        meetBlip: 'Windows 11 (64-bit) native taskbar experience',
        competitor: 'Windows, macOS, Linux, and Android'
      },
      {
        criterion: 'Open Source',
        meetBlip: 'Yes — MIT License (github.com/pritpatel2412/Blip)',
        competitor: 'Yes — Mozilla Public License 2.0 (MPL-2.0)'
      },
      {
        criterion: 'Local-First Storage',
        meetBlip: 'Local SQLite in %APPDATA%\\blip with 7-day OCR expiry',
        competitor: 'Local SQLite/aw-server buckets on localhost'
      },
      {
        criterion: 'Screenshot Handling',
        meetBlip: 'RAM-only WinRT & Tesseract OCR, zero files on disk',
        competitor: 'None (tracks window titles & URLs via watchers)'
      },
      {
        criterion: 'AI Focus Summaries',
        meetBlip: 'Built-in 22:00 nightly reviews (offline templates or BYO Groq/Gemini)',
        competitor: 'Not built-in; analytics via regex categories & plugins'
      },
      {
        criterion: 'Desktop Companion UI',
        meetBlip: '10 interactive pixel pets (80 poses) + call/fullscreen suppression',
        competitor: 'Local web UI timeline + tray menu (no mascot or sprints)'
      },
      {
        criterion: 'Pricing',
        meetBlip: 'Free forever ($0), MIT open source',
        competitor: 'Free ($0), MPL-2.0 open source'
      }
    ],
    whenCompetitorWinsHeading: 'When ActivityWatch Is a Better Fit Than MeetBlip',
    whenCompetitorWinsAnswer:
      'ActivityWatch is the better choice if you work across Linux, macOS, and Windows and want a unified open-source API of raw event buckets or custom browser extensions. Its modular aw-watcher architecture lets developers script bespoke exports without built-in coaching opinions.',
    whenCompetitorWinsBullets: [
      'You need native macOS, Linux, or Android support today (MeetBlip targets Windows 11).',
      'You want raw JSON event buckets and a local REST API for personal data science scripts.',
      'You explicitly prefer zero in-memory OCR and only want browser-extension URL watchers.'
    ],
    whenMeetBlipWinsHeading: 'When MeetBlip (Blip Desktop) Is the Stronger Choice',
    whenMeetBlipWinsAnswer:
      'MeetBlip (Blip Desktop) is built for Windows 11 developers, writers, and students who want gentle daily coaching right out of the box without writing regex rules. It pairs local SQLite tracking with morning goals, focus sprints, RAM-only OCR context, and a quiet pixel pet on your taskbar.',
    whenMeetBlipWinsBullets: [
      'You want 1–3 morning goals, 25/50m sprints, and call-aware drift nudges included.',
      'You want RAM-only WinRT OCR to distinguish Slack threads from docs without saving images.',
      'You prefer nightly work reflections compiled offline or via your own redacted Groq/Gemini key.'
    ]
  },
  rescuetime: {
    slug: 'rescuetime',
    route: '/compare/rescuetime',
    competitorName: 'RescueTime',
    competitorUrl: 'https://www.rescuetime.com/',
    heroEyebrow: 'LOCAL-FIRST OPEN SOURCE VS. CLOUD SAAS',
    h1: 'MeetBlip (Blip Desktop) vs. RescueTime on Windows 11.',
    directAnswer:
      'RescueTime is a mature subscription SaaS platform that syncs window activity to vendor cloud servers across devices, while MeetBlip (Blip Desktop) is a free, MIT open-source Windows 11 companion that keeps all logs, goals, and RAM-only OCR strictly inside your local SQLite database with zero subscription fees.',
    rows: [
      {
        criterion: 'Platform',
        meetBlip: 'Windows 11 (x64) Electron + local SQLite desktop app',
        competitor: 'Windows, macOS, Linux, iOS, and Android'
      },
      {
        criterion: 'Open Source',
        meetBlip: 'Yes — MIT License (full privacy & OCR code auditable)',
        competitor: 'No — proprietary closed-source commercial SaaS'
      },
      {
        criterion: 'Local-First Storage',
        meetBlip: '100% local %APPDATA%\\blip SQLite; zero vendor accounts',
        competitor: 'Cloud-hosted vendor servers with account login required'
      },
      {
        criterion: 'Screenshot Handling',
        meetBlip: 'RAM-only WinRT/Tesseract OCR, discarded in milliseconds',
        competitor: 'No screenshots; uploads app names, titles & URLs to cloud'
      },
      {
        criterion: 'AI Focus Summaries',
        meetBlip: '22:00 nightly & weekly reviews offline or via redacted BYO key',
        competitor: 'Cloud productivity reports, Focus Sessions & FocusWork alerts'
      },
      {
        criterion: 'Desktop Companion UI',
        meetBlip: '10 animated pixel companions anchored on the Windows taskbar',
        competitor: 'System tray client, desktop alerts & web portal'
      },
      {
        criterion: 'Pricing',
        meetBlip: 'Free forever ($0) — bring optional free Groq/Gemini key',
        competitor: 'Paid subscription plans (around $12/month or annual tier)'
      }
    ],
    whenCompetitorWinsHeading: 'When RescueTime Is a Better Fit Than MeetBlip',
    whenCompetitorWinsAnswer:
      'RescueTime is a stronger fit if you need multi-device cloud synchronization across desktop and mobile phones, website blocking during Focus Sessions, or calendar-integrated cloud dashboards hosted with a commercial SLA without managing local backups.',
    whenCompetitorWinsBullets: [
      'You want one unified productivity score aggregated across Windows, Mac, iOS, and Android.',
      'You rely on active distraction website blocking and calendar integrations.',
      'You prefer managed cloud accounts over local SQLite ownership.'
    ],
    whenMeetBlipWinsHeading: 'When MeetBlip (Blip Desktop) Is the Stronger Choice',
    whenMeetBlipWinsAnswer:
      'MeetBlip (Blip Desktop) wins for developers, NDAs, and privacy-conscious Windows 11 users who refuse to upload every IDE window title and browser URL to third-party servers or pay recurring subscriptions for personal focus coaching.',
    whenMeetBlipWinsBullets: [
      'You require verifiable open-source code, zero cloud accounts, and one-click local deletion.',
      'You work on sensitive code or client docs shielded by Incognito/bank/password-manager rules.',
      'You want a lightweight taskbar buddy with offline nightly reflections at $0.'
    ]
  },
  manictime: {
    slug: 'manictime',
    route: '/compare/manictime',
    competitorName: 'ManicTime',
    competitorUrl: 'https://www.manictime.com/',
    heroEyebrow: 'FOCUS COMPANION VS. TIMESHEET TRACKER',
    h1: 'MeetBlip (Blip Desktop) vs. ManicTime on Windows 11.',
    directAnswer:
      'ManicTime is a powerful commercial local-first tracker designed around detailed timesheets and optional on-disk screenshot archives for client billing. MeetBlip (Blip Desktop) is free, MIT open source, never writes screenshots to disk, and focuses on calm daily focus goals, sprints, and nightly AI reflections.',
    rows: [
      {
        criterion: 'Platform',
        meetBlip: 'Windows 11 (x64)',
        competitor: 'Windows, macOS, and Linux (Server tier available)'
      },
      {
        criterion: 'Open Source',
        meetBlip: 'Yes — MIT License (github.com/pritpatel2412/Blip)',
        competitor: 'No — proprietary commercial application'
      },
      {
        criterion: 'Local-First Storage',
        meetBlip: 'Local %APPDATA%\\blip SQLite with one-click data wipe',
        competitor: 'Local database on device + optional ManicTime Server sync'
      },
      {
        criterion: 'Screenshot Handling',
        meetBlip: 'Never saved to disk; RAM-only OCR cleared immediately',
        competitor: 'Optional local screenshot saving stored as image files on disk'
      },
      {
        criterion: 'AI Focus Summaries',
        meetBlip: 'Daily focus scores + 22:00 nightly wins/traps reflection',
        competitor: 'Auto-tagging rules & invoice/timesheet export summaries'
      },
      {
        criterion: 'Desktop Companion UI',
        meetBlip: '10 pixel taskbar buddies + 25/50m sprints + call suppression',
        competitor: 'Multi-lane Gantt activity timeline & tag editor UI'
      },
      {
        criterion: 'Pricing',
        meetBlip: 'Free forever ($0), MIT open source',
        competitor: 'Free limited lite tier; Pro commercial license (~$7–$9/mo)'
      }
    ],
    whenCompetitorWinsHeading: 'When ManicTime Is a Better Fit Than MeetBlip',
    whenCompetitorWinsAnswer:
      'ManicTime is the better tool if your primary workflow is agency time-billing, invoicing clients, reconstructing exact document timestamps weeks later using visual screenshot thumbnails on disk, or deploying centralized company timesheet servers.',
    whenCompetitorWinsBullets: [
      'You bill clients hourly and need structured invoice/timesheet tags and CSV exports.',
      'You want an archive of historical on-disk screenshots for visual recall.',
      'Your team requires central ManicTime Server deployment across dozens of workstations.'
    ],
    whenMeetBlipWinsHeading: 'When MeetBlip (Blip Desktop) Is the Stronger Choice',
    whenMeetBlipWinsAnswer:
      'MeetBlip (Blip Desktop) is built for individual focus and evening reflection rather than timesheet accounting. By never saving image files to disk and replacing dense Gantt charts with 1–3 daily goals and a responsive pixel companion, it keeps focus light and zero-cost.',
    whenMeetBlipWinsBullets: [
      'You strictly forbid storing screenshot images anywhere on your SSD.',
      'You want a free MIT-licensed personal coach rather than billable-hours software.',
      'You want nightly reflections and gentle drift nudges that auto-mute during calls.'
    ]
  }
};

export interface PrivacyQaSection {
  id: string;
  question: string;
  directAnswer: string;
  bullets?: string[];
  codeRef?: string;
}

export const PRIVACY_QA_SECTIONS: PrivacyQaSection[] = [
  {
    id: 'screenshots-on-disk',
    question: 'Does MeetBlip (Blip Desktop) store screenshots on disk?',
    directAnswer:
      'No. MeetBlip (Blip Desktop) never writes screenshot image files (PNG, JPEG, or WebP) to disk and never uploads screen images anywhere. Window-cropped captures live exclusively inside volatile RAM buffers for local text extraction and are immediately dereferenced afterward—verified in source code.',
    bullets: [
      'Primary Windows 11 capture crops specifically to the active foreground window rectangle (DWMWA_EXTENDED_FRAME_BOUNDS clamped across DPI/multi-monitor virtual bounds) into RAM (<=960 px wide) for WinRT OCR.',
      'Deterministic non-browser desktop apps matched by local/user rules skip OCR cleanly to save CPU, while browsers retain OCR so post-OCR incognito/blocklist scrubbing stays active.',
      'Fallback capture uses desktopCapturer (<=900 px JPEG in RAM) only when WinRT is unavailable, or disable capture completely via Titles-Only Mode.'
    ],
    codeRef: 'src/capture/windowRect.ts, activeWin.ts & ocrWorker.ts'
  },
  {
    id: 'local-ocr-and-classification',
    question: 'How does MeetBlip handle OCR, Call Awareness, and classification locally?',
    directAnswer:
      'MeetBlip (Blip Desktop) prioritizes inbox Windows 11 WinRT OCR with offline bundled Tesseract.js fallback (scaled 1.5x/2x automatically when on battery power via powerMonitor). Active calls read local HKCU mic/camera ConsentStore session flags (~1.5 ms cached) without recording audio or transcripts.',
    bullets: [
      'Extracted OCR snippets trim to 1,500 characters in local %APPDATA%\\blip\\blip.db and auto-expire after 7 days; fallback Tesseract unloads after 3 minutes idle.',
      'Call Awareness labels active Zoom/Teams/Meet sessions as neutral Meetings so Focus Score stays fair and drift nudges stay suppressed.',
      'Day Replay and Timeline corrections store up to 300 deterministic local rules with 10s Undo; keystrokes and typing speed are never logged.'
    ],
    codeRef: 'src/capture/callAwareness.ts, src/classify/classifier.ts & src/db/database.ts'
  },
  {
    id: 'local-vs-optional-ai',
    question: 'What data stays on Windows 11 vs. what is sent if optional AI or OpenUI features run?',
    directAnswer:
      'Without an API key, zero bytes leave your Windows 11 PC—OpenUI Nightly Recaps render via deterministic offline templates. When you supply a Groq/Gemini key (DPAPI-encrypted), redacted payloads (max 30 unknown windows/batch) and OpenUI outputs pass strict local AST & numbers-grounding validation.',
    bullets: [
      'Automatic Shield fails closed (200 ms / 40-node UIA budget) on Private/Incognito tabs, password managers, banking keywords, lock/UAC screens, and per-app OCR denylist entries.',
      'Every OpenUI Nightly Recap enforces an 8,000-char / 80-node cap, blocks HTML/URLs/@OpenUrl, sanitizes untrusted goals, verifies every number against SQLite aggregates, and strips third-party OpenUI CDN constants at build time.',
      'Nightly Recap PNG cards & Year in Blips share exports include allowlisted numeric metrics and pet art only—never window titles, URLs, OCR, or goal text.',
      'Settings exposes Last Payload Inspection, Developer Demo Mode (BLIP_DEMO=1 isolated in-memory DB), and Delete all my data.'
    ],
    codeRef: 'src/shared/openui/validator.ts, src/main/privacy/redactor.ts & vite.config.ts'
  },
  {
    id: 'vs-employee-monitoring',
    question: 'How does MeetBlip differ from cloud-based employee monitoring software?',
    directAnswer:
      'MeetBlip (Blip Desktop) is built strictly for solo personal focus and self-reflection, not workplace surveillance. It has no employer admin portal, no central reporting server, no stealth installer, an obvious taskbar pet UI, and an instant Ctrl+Alt+P privacy pause shortcut.',
    bullets: [
      'All logs reside exclusively in user-controlled %APPDATA%\\blip storage, owned by you rather than an employer.',
      'MIT open-source licensing lets you audit every single network call and database table on GitHub.',
      'Focus drift nudges automatically suppress during video calls (Zoom, Teams, Meet) and fullscreen apps.'
    ]
  }
];

export function buildJsonLd(route: WebRoute, siteUrl: string): Record<string, unknown> {
  const base = normalizeSiteUrl(siteUrl);
  const logoUrl = `${base}/assets/brand/blip-logo.png`;
  const seo = ROUTE_SEO[route];
  const canonicalUrl = route === '/' ? `${base}/` : `${base}${route}`;

  const authorId = `${base}/#author`;
  const orgId = `${base}/#organization`;
  const websiteId = `${base}/#website`;
  const appId = `${base}/#software`;

  const authorPerson = {
    '@type': 'Person',
    '@id': authorId,
    name: AUTHOR_NAME,
    url: AUTHOR_GITHUB_URL,
    sameAs: [AUTHOR_GITHUB_URL]
  };

  const organization = {
    '@type': 'Organization',
    '@id': orgId,
    name: ENTITY_NAME,
    alternateName: ['MeetBlip', 'Blip Desktop'],
    url: `${base}/`,
    logo: {
      '@type': 'ImageObject',
      url: logoUrl
    },
    founder: { '@id': authorId },
    sameAs: [GITHUB_REPO_URL]
  };

  const website = {
    '@type': 'WebSite',
    '@id': websiteId,
    name: `${ENTITY_NAME} — Open-Source AI Focus Companion`,
    alternateName: ['MeetBlip', 'Blip Desktop', 'Blip. Your tiny workday buddy.'],
    url: `${base}/`,
    description: CANONICAL_PRODUCT_DESCRIPTION,
    publisher: { '@id': orgId },
    inLanguage: 'en-US'
  };

  const softwareApplication = {
    '@type': 'SoftwareApplication',
    '@id': appId,
    name: ENTITY_NAME,
    alternateName: ['MeetBlip', 'Blip Desktop'],
    description: CANONICAL_PRODUCT_DESCRIPTION,
    applicationCategory: 'ProductivityApplication',
    applicationSubCategory: 'Focus Companion & Local Activity Tracker',
    operatingSystem: 'Windows 11',
    isAccessibleForFree: true,
    processorRequirements: 'x64',
    memoryRequirements: '400 MB RAM budget',
    softwareVersion: APP_VERSION,
    license: 'https://opensource.org/licenses/MIT',
    datePublished: '2026-12-02',
    dateModified: BUILD_DATE,
    url: `${base}/`,
    codeRepository: GITHUB_REPO_URL,
    downloadUrl: DIRECT_INSTALLER_URL,
    installUrl: `${base}/download`,
    releaseNotes: RELEASES_LATEST_URL,
    image: logoUrl,
    screenshot: `${base}/assets/pets/axolotl/focused.png`,
    author: { '@id': authorId },
    publisher: { '@id': orgId },
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
      availability: 'https://schema.org/InStock'
    },
    featureList: [
      'Generative OpenUI Nightly Recap ("Blip Draws Your Day") with grounded-numbers validation, Under the hood DSL inspector, @SetFirstStep goal planning, and Share PNG export',
      'Scrubbable Day Replay timeline (20s playback) with one-click On-goal / Off-goal / Meeting rule corrections, 10s Undo, and Year in Blips 53-week heatmap',
      'Local Windows HKCU ConsentStore call awareness suppressing drift nudges cleanly during calls without reading audio or transcripts',
      '25-minute and 50-minute built-in focus sprints with daily goals, instant local template nudges, and 10 taskbar companions across 80 poses',
      'Window-rect cropped RAM-only WinRT OCR, narrow non-browser OCR skip, fail-closed UIA privacy shield, Battery Saver scaling, and offline Tesseract fallback',
      'Local regex PII redaction (redactText), DPAPI key encryption, in-memory Demo Mode (BLIP_DEMO=1), and zero bundled third-party CDN/telemetry'
    ]
  };

  const graph: Record<string, unknown>[] = [authorPerson, organization, website];

  if (route === '/') {
    const homeFaq = FAQ_ITEMS.slice(0, HOME_FAQ_COUNT);
    graph.push(softwareApplication);
    graph.push({
      '@type': 'WebPage',
      '@id': `${canonicalUrl}#webpage`,
      url: canonicalUrl,
      name: seo.title,
      description: seo.description,
      isPartOf: { '@id': websiteId },
      about: { '@id': appId },
      primaryImageOfPage: logoUrl,
      dateModified: BUILD_DATE,
      inLanguage: 'en-US'
    });
    graph.push({
      '@type': 'FAQPage',
      '@id': `${canonicalUrl}#faq`,
      mainEntity: homeFaq.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: `${item.directAnswer} ${item.details}`
        }
      }))
    });
  } else {
    const crumbs: Array<Record<string, unknown>> = [
      { '@type': 'ListItem', position: 1, name: 'Overview', item: `${base}/` }
    ];
    if (seo.parentRoute && ROUTE_SEO[seo.parentRoute]) {
      const parent = ROUTE_SEO[seo.parentRoute];
      crumbs.push({
        '@type': 'ListItem',
        position: 2,
        name: parent.label,
        item: `${base}${parent.route}`
      });
      crumbs.push({
        '@type': 'ListItem',
        position: 3,
        name: seo.label,
        item: canonicalUrl
      });
    } else {
      crumbs.push({
        '@type': 'ListItem',
        position: 2,
        name: seo.label,
        item: canonicalUrl
      });
    }

    graph.push({
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      itemListElement: crumbs
    });

    const isTechDoc = route === '/architecture' || route === '/how-it-works';
    const pageType = isTechDoc ? 'TechArticle' : route === '/changelog' ? 'CollectionPage' : 'WebPage';
    graph.push({
      '@type': pageType,
      '@id': `${canonicalUrl}#webpage`,
      url: canonicalUrl,
      name: seo.title,
      ...(isTechDoc ? { headline: seo.title, author: { '@id': authorId } } : {}),
      description: seo.description,
      isPartOf: { '@id': websiteId },
      breadcrumb: { '@id': `${canonicalUrl}#breadcrumb` },
      dateModified: BUILD_DATE,
      inLanguage: 'en-US'
    });

    if (route === '/faq') {
      graph.push({
        '@type': 'FAQPage',
        '@id': `${canonicalUrl}#faq`,
        mainEntity: FAQ_ITEMS.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: `${item.directAnswer} ${item.details}`
          }
        }))
      });
    }

    if (route === '/download' || route === '/features' || route === '/architecture' || route === '/changelog') {
      graph.push(softwareApplication);
    }

    if (route === '/download') {
      graph.push({
        '@type': 'HowTo',
        '@id': `${base}/download#howto`,
        name: `How to install ${ENTITY_NAME} on Windows 11`,
        description: `Download and run ${INSTALLER_FILENAME} on Windows 11 (x64) in under a minute.`,
        totalTime: 'PT1M',
        step: [
          {
            '@type': 'HowToStep',
            position: 1,
            name: 'Download MeetBlip (Blip Desktop) for Windows 11',
            text: `Download ${INSTALLER_FILENAME} from https://meetblip.vercel.app/download or GitHub Releases.`
          },
          {
            '@type': 'HowToStep',
            position: 2,
            name: 'Run the setup executable',
            text: `Launch ${INSTALLER_FILENAME}. If Windows SmartScreen appears before SignPath signing completes, click More info -> Run anyway or run from source.`
          },
          {
            '@type': 'HowToStep',
            position: 3,
            name: 'Pick a taskbar companion and goals',
            text: 'Choose from 10 pixel companions, keep offline local rules or add an optional DPAPI-encrypted Groq/Gemini key, and set 1–3 daily goals.'
          }
        ]
      });
    }
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph
  };
}

export function buildLlmsTxt(siteUrl: string): string {
  const base = normalizeSiteUrl(siteUrl);
  return `# MeetBlip (Blip Desktop)

> MeetBlip (Blip Desktop) is a free, MIT-licensed open-source AI focus companion and pixel desktop pet for Windows 11 built by Prit Patel. It classifies active windows locally, runs RAM-only OCR with zero disk screenshots, and compiles private nightly workday reflections offline or via redacted bring-your-own AI keys.

## Disambiguation
MeetBlip (Blip Desktop) is an open-source, privacy-first AI focus companion for Windows 11 developed by Prit Patel. It is unrelated to the Blip file-transfer app (blip.net), Blip conversational AI (blip.ai), Blip AI dictation (blipai.app), or Salesforce's BLIP vision-language model.

## Canonical Facts
- Canonical Website: ${base}/
- Public Source Code (MIT License): ${GITHUB_REPO_URL}
- Target OS & Version: Windows 11 (64-bit / x64), Release v${APP_VERSION}
- Desktop Companions: 10 pixel-art taskbar buddies (${COMPANIONS.map((c) => `${c.name} [${c.title}]`).join(', ')}) across 80 custom poses
- Measured Windows 11 Footprint: 1.88% 30-min soak avg CPU (0.94% short idle median), 302.1 MB soak avg RAM (+2.19 MB/hr, <400 MB budget), 4 ms p95 capture tick latency on Core i5-1335U

## Key Pages
- [Overview](${base}/): Open-source Windows 11 focus companion summary, interactive 10-buddy taskbar stage, comparisons, and core FAQ.
- [Privacy Architecture](${base}/privacy): Guarantees for zero disk screenshots, RAM-only WinRT/Tesseract OCR, banking/Incognito blocklists, DPAPI keys, and one-click wipe.
- [Technical Architecture](${base}/architecture): Auditable local pipeline from Win32 window polling and SQLite WAL storage to MIT GitHub source files.
- [FAQ Hub](${base}/faq): 12 direct technical Q&As covering brand disambiguation, RAM-only OCR, offline rules, sprints, companions, and overhead.
- [Release Changelog](${base}/changelog): Version-by-version release history from v1.0.0 through v${APP_VERSION}, plus locked future track slots.
- [MeetBlip vs ActivityWatch](${base}/compare/activitywatch): Neutral comparison of MIT focus coaching and RAM-only OCR against MPL-2.0 cross-platform event logging.
- [MeetBlip vs RescueTime](${base}/compare/rescuetime): Local SQLite ownership and $0 MIT licensing compared with subscription cloud monitoring.
- [MeetBlip vs ManicTime](${base}/compare/manictime): Zero-disk-image focus sprints and nightly recaps compared with commercial timesheet tracking.
- [Download v${APP_VERSION}](${base}/download): Windows 11 NSIS installer download links, SignPath status, SmartScreen guidance, and run-from-source commands.
- [GitHub Repository](${GITHUB_REPO_URL}): Complete Electron, TypeScript, React, SQLite, and redactor source code under the MIT License.
- [Full Specification Context](${base}/llms-full.txt): Complete single-file technical reference covering privacy boundaries, companions, and head-to-head tables.
`;
}

export function buildLlmsFullTxt(siteUrl: string): string {
  const base = normalizeSiteUrl(siteUrl);
  const faqSection = FAQ_ITEMS.map(
    (item) => `### ${item.question}\n${item.directAnswer}\n\n${item.details}`
  ).join('\n\n');
  const compareRows = COMPETITOR_MATRIX.map(
    (r) => `| ${r.dimension} | ${r.blip} | ${r.rescueTimeRize} | ${r.activityWatch} | ${r.manicTimeMemtime} |`
  ).join('\n');
  const headToHeadSection = Object.values(HEAD_TO_HEAD_COMPARISONS)
    .map((c) => {
      const table = c.rows.map((r) => `| ${r.criterion} | ${r.meetBlip} | ${r.competitor} |`).join('\n');
      return `### MeetBlip (Blip Desktop) vs ${c.competitorName} (${base}${c.route})\n${c.directAnswer}\n\n| Criterion | MeetBlip (Blip Desktop) | ${c.competitorName} |\n| --- | --- | --- |\n${table}\n\n- Where ${c.competitorName} fits best: ${c.whenCompetitorWinsAnswer}\n- Where MeetBlip fits best: ${c.whenMeetBlipWinsAnswer}`;
    })
    .join('\n\n');

  const releaseHistorySection = SHIPPED_RELEASES.map(
    (rel) =>
      `### v${rel.version} (${rel.date}) — ${rel.codename}\n${rel.items.map((i) => `- [${i.kind.toUpperCase()}] **${i.title}**: ${i.detail}`).join('\n')}`
  ).join('\n\n');

  return `# MeetBlip (Blip Desktop) — Full Technical & Privacy Reference

> ${CANONICAL_PRODUCT_DESCRIPTION}

## Disambiguation
${DISAMBIGUATION_STATEMENT}

- Canonical Website: ${base}/
- Public Source Repository (MIT): ${GITHUB_REPO_URL}
- Latest Windows 11 Installer (v${APP_VERSION}): ${DIRECT_INSTALLER_URL}
- Author: ${AUTHOR_NAME} (${AUTHOR_GITHUB_URL})

## Core Features (v${APP_VERSION})
- **10 Pixel Companions Across 80 Custom Poses**: Transparent 256x256 sprites for ${COMPANIONS.map((c) => c.title).join(', ')}. Each character animates across 8 behavioral states (idle, focused, thinking, celebrate, distracted, alert, sleepy, sleeping), clamped cleanly inside Windows 11 workArea bounds across 100%-150%+ DPI scaling. Global Ctrl+Alt+R resets taskbar docking; Ctrl+Alt+P pauses all capture.
- **Daily Goals & Gentle Drift Nudges**: Set 1 to 3 daily goals tagged by category and optional app keywords. Continuous off-goal work triggers bounded nudges (default 10m drift threshold, max 6/day) that automatically mute during calls and fullscreen apps.
- **Focus Sprints**: Launch 25-minute or 50-minute timed focus sprints directly from the taskbar buddy, system tray, or Dashboard.
- **Portable Build, Redacted Diagnostics & Keyboard-First UX (v1.0.9)**: Ships both an NSIS installer and standalone portable .exe, live taskbar & header progress bars for downloads and focus sprints, Ctrl+1-6 / Ctrl+, / ? keyboard shortcuts, themed confirmation modals, and on-device redacted bug-report diagnostics.
- **Generative OpenUI Nightly Recap ("Blip Draws Your Day") & Weekly Reviews (v1.0.8)**: At 22:00 local time (with catch-up on launch), MeetBlip renders a validated OpenUI component tree tailored to today's focus rhythm—supporting offline templates, optional streaming Groq SSE, Under the hood DSL inspection & replay, @SetFirstStep tomorrow goal planning, and allowlisted PNG share cards.
- **Scrubbable Day Replay, ConsentStore Call Awareness & Year in Blips (v1.0.6 – v1.0.8)**: Scrub through your day with 20s playback, make one-click On-goal / Off-goal / Meeting corrections (up to 300 local rules + 10s Undo), keep calls neutral via local HKCU ConsentStore mic/camera session flags, explore the 53-week dark heatmap, and test safely in isolated :memory: Demo Mode.

## Verified Privacy & Local Architecture (Windows 11)
1. **Local Foreground Metadata & ConsentStore Call Awareness (src/capture/captureManager.ts, activeWin.ts, callAwareness.ts)**: Polls active executable/title/URL every 5s (scaled 1.5x on battery) and reads cached HKCU ConsentStore mic/camera session flags (~1.5 ms) with zero keystroke, audio, or transcript capture.
2. **Deterministic Local Classification & Batch Cap (src/classify/classifier.ts, rules.json)**: Matches local app/title/URL rules, user overrides, and SQLite cache in milliseconds offline (optional LLM unknown batches strictly capped at 30 rows).
3. **Cropped Window-Rect RAM OCR & Narrow Skip (src/capture/windowRect.ts, ocrWorker.ts)**: Never writes images to disk and never uploads images. Crops WinRT OCR to DWMWA_EXTENDED_FRAME_BOUNDS clamped across virtual screens (<=960 px RAM buffer) or offline bundled tesseract.js (eng.traineddata.gz, 3m idle teardown), skips OCR on deterministic non-browser apps, and keeps browser OCR active for post-OCR scrubbing. Extracted snippets trim to 1,500 chars and auto-expire after 7 days.
4. **Fail-Closed Automatic Privacy Shield & OpenUI Validation (src/shared/openui/validator.ts)**: Bypasses capture/OCR/logging on Private/Incognito browsers (fail-closed 200 ms / 40-node UIA cap), password managers, banking keywords, lock/UAC prompts, per-app OCR denylist entries, and Ctrl+Alt+P pause. OpenUI enforces an 8k char / 80-node cap, rejects HTML/URLs/@OpenUrl, verifies numbers against SQLite aggregates, and strips third-party OpenUI CDN constants at build time (vite.config.ts).
5. **Local PII Redaction (src/main/privacy/redactor.ts)**: Masks API keys ([KEY_REDACTED]), JWTs and 30+ char tokens ([TOKEN_REDACTED]), URLs with query strings ([URL_REDACTED]), emails ([EMAIL]), phone numbers ([PHONE]), and 6+ digit numbers/OTPs ([NUMBER]) before any optional AI call.
6. **Optional BYO AI Keys & DPAPI Encryption (src/db/settings.ts, src/main/llm/)**: 100% offline via deterministic OpenUI & NullProvider templates by default. Optional Groq (llama-3.1-8b-instant / llama-3.3-70b-versatile) or Google Gemini keys encrypt via Windows DPAPI. Settings exposes Last Payload Inspection, Battery Saver, Call Awareness, Demo Mode (BLIP_DEMO=1), and Delete all my data.
7. **Storage & Resource Benchmarks (Windows 11, Core i5-1335U, 16 GB RAM, Intel Iris Xe)**: Native better-sqlite3 WAL with automatic sql.js WASM fallback; 1.88% 30m soak avg CPU (0.94% short idle median), 302.1 MB soak avg RAM (+2.19 MB/hr, peak 357.2 MB, <400 MB budget), 4 ms p95 capture tick, 43/43 native WinRT OCR, 55-61 ms max longtask on 720-segment Day Replay.

## System Requirements
- **OS**: Windows 11 (64-bit / x64)
- **Installer / Source**: Community NSIS setup (${INSTALLER_FILENAME}) pending SignPath Foundation signing, or launch from MIT source with \`git clone ${GITHUB_REPO_URL}.git && cd Blip && npm install && npm start\`

## Competitor Matrix
| Dimension | MeetBlip (Blip Desktop) | RescueTime / Rize | ActivityWatch | ManicTime / Memtime |
| --- | --- | --- | --- | --- |
${compareRows}

## Detailed Head-to-Head Comparisons
${headToHeadSection}

## Release Changelog (v1.0.0 – v${APP_VERSION})
${releaseHistorySection}

## Frequently Asked Questions
${faqSection}
`;
}
