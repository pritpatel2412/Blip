import type { WebRoute } from '../components/Navbar';
import {
  APP_VERSION,
  COMPANIONS,
  DIRECT_INSTALLER_URL,
  GITHUB_REPO_URL,
  INSTALLER_FILENAME,
  RELEASES_LATEST_URL
} from './companions';

export const DEFAULT_SITE_URL = 'https://meetblip.vercel.app';
export const BUILD_DATE = '2026-12-06';

export const CANONICAL_PRODUCT_DESCRIPTION =
  'Blip is a privacy-first AI desktop companion for Windows 11 that helps users understand their computer activity, maintain focus, detect productivity drift and review their workday through an interactive pixel companion.';

export function normalizeSiteUrl(raw?: string): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  return trimmed || DEFAULT_SITE_URL;
}

export interface RouteSeoMeta {
  route: WebRoute;
  label: string;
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
    title: 'Blip Desktop — Privacy-First AI Focus Companion for Windows 11',
    description:
      'A free, open-source AI desktop companion for Windows 11. Keep one of 10 pixel buddies on your taskbar with RAM-only OCR and private daily focus reviews.',
    ogType: 'website',
    changefreq: 'weekly',
    priority: '1.0'
  },
  '/features': {
    route: '/features',
    label: 'Features',
    title: 'Features — Focus Sprints, Drift Detection & 10 Pixel Buddies | Blip',
    description:
      'Explore Blip features: automatic drift nudges, 25/50m focus sprints, 8-state pixel pet physics, meeting suppression, and nightly reviews on Windows 11.',
    ogType: 'website',
    changefreq: 'weekly',
    priority: '0.9'
  },
  '/how-it-works': {
    route: '/how-it-works',
    label: 'How It Works',
    title: 'How Blip Works — RAM-Only OCR, Local Redaction & Offline Mode',
    description:
      'Technical deep dive into Blip privacy guarantees: Windows WinRT & Tesseract OCR in RAM, redactText() PII masking, DPAPI encryption, and offline rules.',
    ogType: 'article',
    changefreq: 'monthly',
    priority: '0.9'
  },
  '/alternatives': {
    route: '/alternatives',
    label: 'Alternatives',
    title: 'Blip vs RescueTime, Rize & ActivityWatch — Local Alternative',
    description:
      'Compare Blip Desktop with RescueTime, Rize, ActivityWatch, Timeular, and ManicTime on local storage, OCR privacy, offline execution, and open-source licensing.',
    ogType: 'website',
    changefreq: 'weekly',
    priority: '0.9'
  },
  '/faq': {
    route: '/faq',
    label: 'FAQ',
    title: 'Blip FAQ — Local OCR, Offline Usage, Privacy & Windows 11 Setup',
    description:
      'Direct technical answers about Blip: zero disk screenshots, WinRT/Tesseract OCR, optional Groq/Gemini keys, SmartScreen, CPU/RAM budget, and comparisons.',
    ogType: 'website',
    changefreq: 'weekly',
    priority: '0.8'
  },
  '/download': {
    route: '/download',
    label: 'Download',
    title: `Download Blip v${APP_VERSION} for Windows 11 (.exe) — Free Open Source`,
    description:
      `Download ${INSTALLER_FILENAME} for Windows 11 (x64) or run from source on GitHub. Free MIT open-source software under 5% CPU and 400 MB RAM.`,
    ogType: 'website',
    changefreq: 'weekly',
    priority: '0.9'
  },
  '/privacy': {
    route: '/privacy',
    label: 'Privacy Policy',
    title: 'Privacy Policy — Blip Desktop | RAM-Only OCR & Zero Telemetry',
    description:
      'Read Blip privacy commitments: zero disk screenshots, 7-day local OCR expiry, bank/password/Incognito blocklists, DPAPI keys, and one-click wipe.',
    ogType: 'article',
    changefreq: 'monthly',
    priority: '0.7'
  },
  '/terms': {
    route: '/terms',
    label: 'Terms of Service',
    title: 'Terms of Service — Blip Desktop Companion (MIT Open Source)',
    description:
      'Terms of Service for Blip Desktop on Windows 11 covering MIT open-source software usage, optional BYO AI keys, and local data ownership.',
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

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'what-is-blip',
    question: 'What is Blip?',
    directAnswer: CANONICAL_PRODUCT_DESCRIPTION,
    details:
      'Built for Windows 11 (x64) with Electron, TypeScript, React, and local SQLite, Blip (distinct from BrightHR shift software) anchors a pixel companion flush on your taskbar instead of burying your workday inside SaaS dashboards.'
  },
  {
    id: 'how-blip-tracks-productivity',
    question: 'How does Blip track productivity?',
    directAnswer:
      'Blip polls active foreground window metadata every 5 seconds locally on Windows 11 and categorizes workflow time using deterministic app/URL rules, cached labels, and optional in-memory text extraction—never keystroke logging.',
    details:
      'When your active app matches built-in or custom rules (such as VS Code, terminals, GitHub, or docs), Blip records focused work intervals locally and updates your daily focus score, switch count, and hourly cadence.'
  },
  {
    id: 'does-blip-upload-screenshots',
    question: 'Does Blip upload or save screenshots to disk?',
    directAnswer:
      'No. Blip never writes screenshot files to your hard drive and never uploads images to any cloud server; downscaled frames stay strictly in RAM for local OCR and are immediately dereferenced.',
    details:
      'OCR snippets extracted in memory are capped at 1,500 characters, stored only inside your local %APPDATA%\\blip SQLite database, and auto-cleared after 7 days—or skipped completely if you turn on Titles-Only Mode.'
  },
  {
    id: 'offline-mode',
    question: 'Can Blip work without an internet connection?',
    directAnswer:
      'Yes. Blip works 100% offline out of the box using local classification rules, a local SQLite cache, deterministic focus drift detection, and code-generated nightly summary templates.',
    details:
      'In offline mode (NullProvider fallback), zero network requests are ever made for categorization, nudges, or daily/weekly reviews.'
  },
  {
    id: 'api-key-requirement',
    question: 'Does Blip require an AI API key?',
    directAnswer:
      'No API key is required to install or use Blip. Connecting your own free Groq or Google Gemini API key is completely optional and only enhances uncategorized batch labeling and natural-language nightly summaries.',
    details:
      'Any API key you enter is encrypted locally using Electron safeStorage (backed by Windows DPAPI), never stored in plaintext, and never sent through an intermediary proxy server.'
  },
  {
    id: 'local-ocr-explained',
    question: 'How does local OCR work on Windows 11?',
    directAnswer:
      'On Windows 11, Blip runs native inbox Windows WinRT OCR (Windows.Media.Ocr) over in-memory window captures at most every 30 seconds by default, falling back to offline bundled Tesseract OCR only when needed.',
    details:
      'Running WinRT OCR keeps Electron renderer/Browser heap free of WebAssembly overhead, while any Tesseract fallback unloads automatically after 3 minutes of inactivity.'
  },
  {
    id: 'privacy-protection',
    question: 'How does Blip protect banking pages, passwords, and sensitive data?',
    directAnswer:
      'Blip skips capture, OCR, and database logging completely whenever Private/Incognito browsers, password managers (1Password, Bitwarden, KeePass, LastPass, Dashlane), banking terms, UAC/lock screens, or Ctrl+Alt+P pause are active.',
    details:
      'Before any optional redacted text goes to your configured Groq or Gemini key, Blip runs local regex redaction (redactText) to replace emails, phone numbers, URL query strings, 6+ digit numbers/OTPs, API keys, and JWT tokens.'
  },
  {
    id: 'what-leaves-device',
    question: 'What data leaves the device when optional cloud AI is enabled?',
    directAnswer:
      'Only sanitized, locally redacted text leaves your device if you supply an API key: short app/title/OCR labels for uncategorized 5-minute batches, or numeric daily aggregates for nightly summaries—and never raw images.',
    details:
      'You can inspect the exact JSON payload last transmitted inside Settings -> Last Payload Inspection, enable Titles-Only Mode to suppress OCR text completely, or omit API keys so zero bytes leave your PC.'
  },
  {
    id: 'windows-requirements-and-smartscreen',
    question: 'Is Blip available for Windows 11, and why does SmartScreen appear?',
    directAnswer:
      `Blip officially supports 64-bit Windows 11 via the ${INSTALLER_FILENAME} installer or open-source Node/Electron launch; community Windows builds are currently unsigned pending SignPath Foundation signing, which may trigger SmartScreen.`,
    details:
      `If Windows SmartScreen warns on ${INSTALLER_FILENAME}, choose More info -> Run anyway, or clone https://github.com/pritpatel2412/Blip and run npm install && npm start directly from source.`
  },
  {
    id: 'compare-rescuetime-rize',
    question: 'How does Blip compare with cloud trackers like RescueTime and Rize?',
    directAnswer:
      'Unlike subscription SaaS platforms such as RescueTime and Rize that sync activity titles and URLs to vendor servers for $10–$30/month, Blip is free, MIT open source, offline-first, and stores SQLite logs strictly on your Windows PC.',
    details:
      'With Blip there are no cloud accounts, no vendor data brokers, and optional BYO AI keys under your direct control.'
  },
  {
    id: 'compare-activitywatch-bossware',
    question: 'How is Blip different from ActivityWatch and employee monitoring software?',
    directAnswer:
      'Unlike employee surveillance software ("bossware"), Blip has no employer dashboard, stealth mode, or remote reporting; compared with ActivityWatch, Blip adds zero-config rules, focus drift nudges, 25/50m sprints, and an interactive taskbar companion.',
    details:
      'ActivityWatch focuses cleanly on extensible raw local timelines, whereas Blip layers gentle focus coaching, automatic meeting/fullscreen suppression, and nightly reviews on top of local SQLite data.'
  },
  {
    id: 'cpu-ram-retention',
    question: 'How much CPU and RAM does Blip use, and how do I delete my data?',
    directAnswer:
      'Blip is engineered to run under 5% average CPU and a 400 MB memory budget—measured at 2.27% average idle CPU, 303–333 MB active RAM, 4–6 ms p95 capture ticks, and 296 ms Dashboard loads on a Windows 11 Core i5-1335U laptop—while auto-purging OCR snippets after 7 days.',
    details:
      'Storage uses native better-sqlite3 in WAL mode with composite indexes (113 ms for 20k segment inserts and 0.8 ms timeline queries) plus automatic sql.js WASM fallback. Clicking "Delete all my data" in Settings wipes all segments, goals, summaries, cache, and stored API keys.'
  }
];

export interface ComparisonRow {
  feature: string;
  blip: string;
  cloudTrackers: string;
}

export const COMPARISON_ROWS: ComparisonRow[] = [
  {
    feature: 'Price & License',
    blip: 'Free & MIT open source ($0 forever)',
    cloudTrackers: 'Typically subscription SaaS ($10–$30/mo)'
  },
  {
    feature: 'Screenshots & OCR',
    blip: 'RAM-only Windows WinRT + local Tesseract fallback, 0 disk writes',
    cloudTrackers: 'Vendor cloud telemetry or periodic screenshots'
  },
  {
    feature: 'Offline Capability',
    blip: '100% offline rule engine, SQLite DB & template nightly reviews',
    cloudTrackers: 'Requires cloud sync for AI/classification features'
  },
  {
    feature: 'AI & PII Redaction',
    blip: 'Optional BYO Groq/Gemini key (DPAPI) + redactText() masking',
    cloudTrackers: 'Vendor-hosted processing & retention policies'
  },
  {
    feature: 'Database & Deletion',
    blip: 'Local %APPDATA%\\blip SQLite (better-sqlite3/WASM), 1-click wipe',
    cloudTrackers: 'Remote vendor servers & account deletion flows'
  },
  {
    feature: 'Focus Coaching UX',
    blip: '10 taskbar pixel buddies + meeting/fullscreen auto-mute',
    cloudTrackers: 'Heavy web dashboards & notification banners'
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
    dimension: 'Primary Platform & Model',
    blip: 'Windows 11 desktop companion (Free / MIT Open Source)',
    rescueTimeRize: 'Cross-platform SaaS subscription',
    activityWatch: 'Cross-platform open-source local watcher (MPL-2.0)',
    manicTimeMemtime: 'Local-first Windows commercial software (paid licenses)'
  },
  {
    dimension: 'Telemetry & Cloud Storage',
    blip: 'Zero mandatory cloud; local SQLite in %APPDATA%\\blip',
    rescueTimeRize: 'Syncs window/URL telemetry to vendor cloud servers',
    activityWatch: '100% local buckets by default',
    manicTimeMemtime: 'Local timeline database on device (optional cloud sync)'
  },
  {
    dimension: 'Screen Context & Privacy',
    blip: 'RAM-only WinRT/Tesseract OCR (7d expiry) + password/Incognito skip + PII redactor',
    rescueTimeRize: 'App/title/URL telemetry & vendor AI categorization',
    activityWatch: 'Window titles/URLs via browser watchers (no OCR)',
    manicTimeMemtime: 'Deep local app/document timeline (ManicTime offers local screenshots)'
  },
  {
    dimension: 'Offline Operation',
    blip: 'Full offline rules, drift nudges & local summary templates',
    rescueTimeRize: 'Limited without vendor cloud API sync',
    activityWatch: 'Full offline logging and local web dashboard',
    manicTimeMemtime: 'Offline-first local tracking'
  },
  {
    dimension: 'Focus Coaching & UX',
    blip: '10 pixel taskbar buddies, 1–3 daily goals, 25/50m sprints, fullscreen/call mute',
    rescueTimeRize: 'Desktop focus alerts, calendar blockers & web reports',
    activityWatch: 'Developer-oriented dashboard; manual regex categorization rules',
    manicTimeMemtime: 'Timeline tagging oriented toward billable hours & reporting'
  }
];

export function buildJsonLd(route: WebRoute, siteUrl: string): Record<string, unknown> {
  const base = normalizeSiteUrl(siteUrl);
  const logoUrl = `${base}/assets/brand/blip-logo.png`;
  const seo = ROUTE_SEO[route];
  const canonicalUrl = route === '/' ? `${base}/` : `${base}${route}`;

  const orgId = `${base}/#organization`;
  const websiteId = `${base}/#website`;
  const appId = `${base}/#software`;

  const organization = {
    '@type': 'Organization',
    '@id': orgId,
    name: 'Blip Desktop',
    alternateName: 'Blip',
    url: `${base}/`,
    logo: {
      '@type': 'ImageObject',
      url: logoUrl
    },
    sameAs: [GITHUB_REPO_URL]
  };

  const website = {
    '@type': 'WebSite',
    '@id': websiteId,
    name: 'Blip — Privacy-First AI Desktop Companion',
    alternateName: 'Blip. Your tiny workday buddy.',
    url: `${base}/`,
    description: CANONICAL_PRODUCT_DESCRIPTION,
    publisher: { '@id': orgId },
    inLanguage: 'en-US'
  };

  const softwareApplication = {
    '@type': 'SoftwareApplication',
    '@id': appId,
    name: 'Blip',
    alternateName: ['Blip Desktop Companion', 'Blip for Windows 11'],
    description: CANONICAL_PRODUCT_DESCRIPTION,
    applicationCategory: 'ProductivityApplication',
    applicationSubCategory: 'Focus & Time Tracking',
    operatingSystem: 'Windows 11 (64-bit)',
    processorRequirements: 'x64',
    memoryRequirements: '400 MB RAM budget',
    softwareRequirements: 'Windows 11 64-bit',
    softwareVersion: APP_VERSION,
    license: 'https://opensource.org/licenses/MIT',
    datePublished: '2026-12-02',
    dateModified: BUILD_DATE,
    url: `${base}/`,
    downloadUrl: DIRECT_INSTALLER_URL,
    installUrl: `${base}/download`,
    releaseNotes: RELEASES_LATEST_URL,
    image: logoUrl,
    screenshot: `${base}/assets/pets/axolotl/focused.png`,
    author: { '@id': orgId },
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
      availability: 'https://schema.org/InStock'
    },
    featureList: [
      'RAM-only Windows WinRT OCR with bundled local Tesseract fallback and zero disk screenshots',
      'Automatic privacy blocklist for Incognito browsers, banking, and password managers',
      '10 interactive Windows taskbar pixel companions across 80 custom poses',
      'Gentle productivity drift detection with automatic call and fullscreen suppression',
      '1–3 daily goals and built-in 25m / 50m focus sprint timer',
      'Nightly 22:00 productivity reviews with offline templates or locally redacted Groq/Gemini AI',
      'Local PII, URL query string, OTP, and API token redaction before optional AI requests',
      'Windows DPAPI (safeStorage) API key encryption and one-click local SQLite wipe'
    ]
  };

  const graph: Record<string, unknown>[] = [organization, website];

  if (route === '/') {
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
  } else {
    graph.push({
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Overview', item: `${base}/` },
        { '@type': 'ListItem', position: 2, name: seo.label, item: canonicalUrl }
      ]
    });

    graph.push({
      '@type': route === '/how-it-works' ? 'TechArticle' : 'WebPage',
      '@id': `${canonicalUrl}#webpage`,
      url: canonicalUrl,
      name: seo.title,
      ...(route === '/how-it-works' ? { headline: seo.title, author: { '@id': orgId } } : {}),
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

    if (route === '/download' || route === '/features') {
      graph.push(softwareApplication);
    }

    if (route === '/download') {
      graph.push({
        '@type': 'HowTo',
        '@id': `${base}/download#howto`,
        name: 'How to install Blip Desktop on Windows 11',
        description: `Download and run ${INSTALLER_FILENAME} on Windows 11 (x64) in under a minute.`,
        totalTime: 'PT1M',
        step: [
          {
            '@type': 'HowToStep',
            position: 1,
            name: 'Download Blip Setup for Windows 11',
            text: `Download ${INSTALLER_FILENAME} from https://meetblip.vercel.app/download or GitHub Releases.`
          },
          {
            '@type': 'HowToStep',
            position: 2,
            name: 'Run the setup executable',
            text: `Launch ${INSTALLER_FILENAME}. If Windows SmartScreen appears on the unsigned community build, click More info -> Run anyway or build from source.`
          },
          {
            '@type': 'HowToStep',
            position: 3,
            name: 'Choose a taskbar companion and goals',
            text: 'Select from 10 companions, pick offline rules or an optional DPAPI-encrypted Groq/Gemini key, and set 1–3 daily goals.'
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
  return `# Blip Desktop

> ${CANONICAL_PRODUCT_DESCRIPTION}

Canonical Website: ${base}/
Source Repository: ${GITHUB_REPO_URL}
Category: Privacy-first AI desktop companion & offline productivity tracker for Windows 11 (not BrightHR employee clock-in software).

## Core Verified Capabilities
- Platform: Windows 11 (64-bit / x64), built with Electron, TypeScript, React, and local SQLite (native better-sqlite3 WAL primary, sql.js WASM fallback).
- Price & License: Free forever ($0), MIT open-source at ${GITHUB_REPO_URL}.
- Resource Budget: Measured at 2.27% average idle CPU (< 5% budget), 302.8–332.6 MB steady RAM (< 400 MB budget), 4–6 ms p95 capture ticks, and 296 ms Dashboard loads on Windows 11 (Core i5-1335U).
- Taskbar & Controls: DPI-locked 220×230 overlay clamped inside screen workArea bounds across 100%–150%+ scaling; Ctrl+Alt+P pauses capture and Ctrl+Alt+R resets pet position to the taskbar.
- Privacy Boundary: 0 disk screenshots. Frames stay in RAM for Windows WinRT OCR (Windows.Media.Ocr primary) or bundled offline Tesseract OCR fallback, capped at 1,500 chars with 7-day SQLite auto-expiry.
- Automatic Shield: Skips Incognito/Private browsing, password managers (1Password, Bitwarden, KeePass, LastPass, Dashlane), banking keywords, lock/UAC screens, and Ctrl+Alt+P pause.
- Offline & Optional AI: Works 100% offline via deterministic rules and summary templates, or uses optional user-supplied Groq/Gemini keys encrypted via Windows DPAPI after local redactText() PII masking.
- Companions (10 characters, 8 states each): ${COMPANIONS.map((c) => `${c.name} (${c.title})`).join(', ')}.

## Canonical Pages
- [Overview](${base}/): Canonical product summary, interactive taskbar preview, and core privacy pillars.
- [Features](${base}/features): Goals, focus sprints (25m/50m), drift detection, 8 pet states, and nightly reviews.
- [How It Works](${base}/how-it-works): Technical architecture of RAM-only OCR, redactText() PII masking, DPAPI storage, and data lifecycle.
- [Alternatives Comparison](${base}/alternatives): Comparison against RescueTime, Rize, ActivityWatch, ManicTime, and Timeular.
- [FAQ](${base}/faq): 12 direct factual answers on privacy, offline use, WinRT/Tesseract OCR, SmartScreen, and comparisons.
- [Download v${APP_VERSION}](${base}/download): Windows 11 installer (${DIRECT_INSTALLER_URL}), SignPath policy, and run-from-source commands.
- [Privacy Policy](${base}/privacy): Guarantees, 7-day OCR retention, and one-click wipe.
- [Full Specification Context](${base}/llms-full.txt): Complete markdown architecture and Q&A document.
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

  return `# Blip Desktop — Technical Architecture, Privacy Specification & Product FAQ

Canonical Website: ${base}/
Download URL: ${DIRECT_INSTALLER_URL}
Source Repository: ${GITHUB_REPO_URL}
Version: ${APP_VERSION}
Tagline: "Blip. Your tiny workday buddy."

## Canonical Product Definition
${CANONICAL_PRODUCT_DESCRIPTION}

## Strict Privacy & Telemetry Boundaries
1. **Local Screenshot Processing (RAM-Only)**: Downscaled frames (<=960px foreground / <=900px screen fallback) exist solely in RAM buffers and are never written as PNG/JPEG files or uploaded to servers.
2. **Local OCR Text Extraction**: Windows uses inbox WinRT \`Windows.Media.Ocr\` first with offline bundled \`tesseract.js\` fallback. Extracted text is capped at 1,500 chars and auto-purged after 7 days in local SQLite (\`%APPDATA%\\blip\\blip.db\`). Titles-Only Mode disables screenshots and OCR completely.
3. **Locally Redacted Contextual Data (\`redactText\`)**: Before any optional LLM call, local regex masks API keys (\`[KEY_REDACTED]\`), JWTs & long tokens (\`[TOKEN_REDACTED]\`), URL query strings (\`[URL_REDACTED]\`), emails (\`[EMAIL]\`), phones (\`[PHONE]\`), and 6+ digit numbers/OTPs (\`[NUMBER]\`).
4. **Optional Cloud AI Requests**: Off unless the user configures their own Groq or Gemini key (encrypted via Windows DPAPI \`safeStorage\`). Batch classification sends redacted app/title and up to 300 redacted OCR chars every 5 minutes only for unclassified windows; nightly 22:00 summaries send daily numeric aggregates and short labels only.
5. **100% Offline Fallback**: Deterministic app/URL matching, SQLite cache, and local template summaries work with zero internet access.

## Comparison Matrix
| Dimension | Blip Desktop (Windows 11) | RescueTime / Rize | ActivityWatch | ManicTime / Memtime |
| --- | --- | --- | --- | --- |
${compareRows}

## Frequently Asked Questions
${faqSection}
`;
}
