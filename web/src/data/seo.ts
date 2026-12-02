import type { WebRoute } from '../components/Navbar';
import {
  COMPANIONS,
  DIRECT_INSTALLER_URL,
  GITHUB_REPO_URL,
  RELEASES_LATEST_URL
} from './companions';

export const DEFAULT_SITE_URL = 'https://blip-desktop.vercel.app';

export function normalizeSiteUrl(raw?: string): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  return trimmed || DEFAULT_SITE_URL;
}

export interface RouteSeoMeta {
  route: WebRoute;
  title: string;
  description: string;
  keywords: string;
  ogType: 'website' | 'article';
  changefreq: 'weekly' | 'monthly';
  priority: string;
}

export const ROUTE_SEO: Record<WebRoute, RouteSeoMeta> = {
  '/': {
    route: '/',
    title: 'Blip — Privacy-First AI Focus Companion & Taskbar Pet for Windows 11',
    description:
      'Blip is a free, open-source AI focus companion for Windows 11. Keep one of 10 pixel buddies on your taskbar, track goals with RAM-only OCR, and get nightly summaries.',
    keywords:
      'Blip, Blip desktop buddy, Windows 11 focus app, privacy-first time tracker, local OCR activity tracker, desktop pet productivity, offline AI focus timer, RescueTime alternative',
    ogType: 'website',
    changefreq: 'weekly',
    priority: '1.0'
  },
  '/download': {
    route: '/download',
    title: 'Download Blip v1.0.0 for Windows 11 (.exe) — Free & Open Source',
    description:
      'Download Blip Setup 1.0.0.exe for Windows 11 (x64) or run directly from source. Free forever, <5% CPU, <400 MB RAM, and zero disk screenshots.',
    keywords:
      'Download Blip, Blip Setup 1.0.0.exe, Windows 11 focus tracker download, open source productivity app Windows',
    ogType: 'website',
    changefreq: 'weekly',
    priority: '0.9'
  },
  '/privacy': {
    route: '/privacy',
    title: 'Privacy Policy — Blip | Zero Disk Screenshots & RAM-Only OCR',
    description:
      'How Blip protects your privacy: RAM-only Tesseract OCR, zero disk screenshots, Windows DPAPI key encryption, automatic bank and Incognito blocklists, and local redaction.',
    keywords:
      'Blip privacy policy, RAM only OCR, private activity tracker Windows 11, local PII redaction',
    ogType: 'article',
    changefreq: 'monthly',
    priority: '0.7'
  },
  '/terms': {
    route: '/terms',
    title: 'Terms of Service — Blip Desktop Companion',
    description:
      'Terms of Service for the Blip Windows 11 desktop companion and website: free usage terms, bring-your-own API key rules, and local data ownership.',
    keywords: 'Blip terms of service, open source Windows focus companion license',
    ogType: 'article',
    changefreq: 'monthly',
    priority: '0.5'
  }
};

export interface FaqItem {
  question: string;
  answer: string;
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    question: 'What is Blip?',
    answer:
      'Blip ("Blip. Your tiny workday buddy.") is a free, open-source desktop focus companion and activity tracker for Windows 11. It anchors one of 10 animated pixel companions on your taskbar, detects your work context in RAM, delivers gentle nudges only when focus drifts, and compiles nightly productivity summaries.'
  },
  {
    question: 'Does Blip save or upload screenshots of my screen?',
    answer:
      'No. Blip never writes screenshots to disk and never uploads images to any cloud server. When screen context changes, a downscaled frame is analyzed strictly in RAM by the local Tesseract OCR engine and dereferenced immediately.'
  },
  {
    question: 'Can Blip run 100% offline without an AI API key?',
    answer:
      'Yes. Blip includes built-in deterministic rules for coding editors, browsers, communication tools, and local template nightly summaries. Optionally, you can add your own free Groq or Google Gemini API key encrypted locally with Windows DPAPI (safeStorage).'
  },
  {
    question: 'How does Blip protect banking pages, passwords, and Incognito tabs?',
    answer:
      'Blip includes an automatic privacy shield that skips screenshot capture, OCR, and logging whenever Private/Incognito/InPrivate browsing is active, password managers (1Password, Bitwarden, KeePass, LastPass, Dashlane) or banking terms appear, or when Windows is locked, sleeping, displaying a UAC prompt, or paused with Ctrl+Alt+P.'
  },
  {
    question: 'How much CPU and RAM does Blip use on Windows 11?',
    answer:
      'Blip is engineered to stay under 5% average CPU and under 400 MB RAM. Its lightweight 5-second window loop triggers OCR only on context changes, and the OCR worker unloads automatically when idle.'
  },
  {
    question: 'How is Blip different from cloud trackers like RescueTime, Rize, or Toggl?',
    answer:
      'Cloud time trackers typically charge $10–$30 per month and stream activity telemetry to vendor servers. Blip is free forever (Rs. 0 / $0), open source on GitHub, stores all SQLite (WASM) logs strictly inside %APPDATA%\\blip on your PC, and avoids noisy dashboards with a quiet taskbar buddy.'
  },
  {
    question: 'Which Windows version is required, and what if SmartScreen appears?',
    answer:
      'Blip requires 64-bit Windows 11 (x64). Because community installer builds (Blip Setup 1.0.0.exe) are currently unsigned, Windows SmartScreen may show a warning—click "More info -> Run anyway" or clone the repository and run npm start from source.'
  }
];

export interface ComparisonRow {
  feature: string;
  blip: string;
  cloudTrackers: string;
}

export const COMPARISON_ROWS: ComparisonRow[] = [
  {
    feature: 'Price',
    blip: 'Free & open source ($0 forever)',
    cloudTrackers: 'Typically $10–$30/month subscriptions'
  },
  {
    feature: 'Screenshots & OCR',
    blip: 'RAM-only local Tesseract OCR, 0 disk writes',
    cloudTrackers: 'Cloud telemetry or periodic disk/cloud captures'
  },
  {
    feature: 'Offline Functionality',
    blip: '100% offline rule engine & local summaries',
    cloudTrackers: 'Requires internet & vendor cloud sync'
  },
  {
    feature: 'AI Privacy Controls',
    blip: 'BYO Groq/Gemini key (DPAPI) + PII/OTP redactor',
    cloudTrackers: 'Vendor-controlled cloud processing'
  },
  {
    feature: 'Database Storage',
    blip: 'Local SQLite (WASM) in %APPDATA%\\blip, 1-click wipe',
    cloudTrackers: 'Remote vendor servers'
  },
  {
    feature: 'Focus UX',
    blip: '10 taskbar pixel buddies + meeting/fullscreen mute',
    cloudTrackers: 'Web dashboards & desktop notifications'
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
    name: 'Blip',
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
    name: 'Blip',
    alternateName: 'Blip. Your tiny workday buddy.',
    url: `${base}/`,
    description: ROUTE_SEO['/'].description,
    publisher: { '@id': orgId },
    inLanguage: 'en-US'
  };

  const softwareApplication = {
    '@type': 'SoftwareApplication',
    '@id': appId,
    name: 'Blip',
    alternateName: 'Blip Desktop Companion',
    description: ROUTE_SEO['/'].description,
    applicationCategory: 'ProductivityApplication',
    applicationSubCategory: 'Focus & Time Tracking',
    operatingSystem: 'Windows 11 (x64)',
    softwareVersion: '1.0.0',
    datePublished: '2026-12-02',
    url: `${base}/`,
    downloadUrl: DIRECT_INSTALLER_URL,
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
      'RAM-only local Tesseract OCR with zero disk screenshots',
      'Automatic privacy blocklist for Incognito browsers, banking, and password managers',
      '10 interactive Windows taskbar pixel companions across 80 custom poses',
      'Gentle focus drift detection with automatic call and fullscreen suppression',
      '1–3 daily goals and 25/50m focus sprint timer',
      'Nightly productivity summaries with offline templates or redacted Groq/Gemini AI',
      'Local PII, URL query, OTP, and token redaction before optional AI requests',
      'Windows DPAPI (safeStorage) API key encryption and one-click local data wipe'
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
      inLanguage: 'en-US'
    });
    graph.push({
      '@type': 'FAQPage',
      '@id': `${base}/#faq`,
      mainEntity: FAQ_ITEMS.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.answer
        }
      }))
    });
  } else {
    const pageLabel =
      route === '/download' ? 'Download' : route === '/privacy' ? 'Privacy Policy' : 'Terms of Service';
    graph.push({
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Overview', item: `${base}/` },
        { '@type': 'ListItem', position: 2, name: pageLabel, item: canonicalUrl }
      ]
    });
    graph.push({
      '@type': 'WebPage',
      '@id': `${canonicalUrl}#webpage`,
      url: canonicalUrl,
      name: seo.title,
      description: seo.description,
      isPartOf: { '@id': websiteId },
      breadcrumb: { '@id': `${canonicalUrl}#breadcrumb` },
      dateModified: '2026-12-02',
      inLanguage: 'en-US'
    });

    if (route === '/download') {
      graph.push(softwareApplication);
      graph.push({
        '@type': 'HowTo',
        '@id': `${base}/download#howto`,
        name: 'How to install Blip on Windows 11',
        description: 'Install and launch Blip on Windows 11 in under a minute.',
        totalTime: 'PT1M',
        step: [
          {
            '@type': 'HowToStep',
            position: 1,
            name: 'Download the Windows 11 installer',
            text: 'Download Blip.Setup.1.0.0.exe from the Blip download page or GitHub Releases.'
          },
          {
            '@type': 'HowToStep',
            position: 2,
            name: 'Run the setup executable',
            text: 'Open Blip.Setup.1.0.0.exe. If Windows SmartScreen warns on the unsigned community build, choose More info -> Run anyway.'
          },
          {
            '@type': 'HowToStep',
            position: 3,
            name: 'Pick your taskbar companion and daily goals',
            text: 'Choose from 10 companions (including Mochi, Yuzu, Pip, Boba, Minty, Blinky, Bandit, Cosmo, Spore, and Sir Pickle), set 1–3 daily goals, and work privately.'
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
  return `# Blip

> Blip. Your tiny workday buddy. A free, open-source, privacy-first desktop AI focus companion for Windows 11.

Blip anchors one of 10 animated pixel companions on your Windows 11 taskbar, classifies active window context locally in RAM with zero disk screenshots, suppresses nudges during meetings or fullscreen apps, and compiles nightly productivity summaries.

## Core Facts
- Platform: Windows 11 (64-bit / x64), built with Electron, React, SQLite (WASM), and Tesseract OCR
- Price & License: Free forever ($0), open source at ${GITHUB_REPO_URL}
- Version: 1.0.0 (Installer: Blip.Setup.1.0.0.exe)
- Resource Budget: < 5% CPU on a 5-second active window loop; < 400 MB RAM with automatic idle OCR worker unload
- Privacy Model: 0 disk screenshots (RAM-only OCR buffer dereferenced immediately), automatic skip on Private/Incognito tabs, password managers, banking keywords, lock screen, UAC prompts, and Ctrl+Alt+P pause
- AI Options: 100% offline rule-based classification & template summaries, or optional Bring-Your-Own free Groq/Gemini API key encrypted with Windows DPAPI (safeStorage) after local PII/OTP/URL-query/token redaction
- Companions (10 total, 80 poses): ${COMPANIONS.map((c) => `${c.name} (${c.title})`).join(', ')}

## Key Pages
- [Overview & Interactive Preview](${base}/): Product overview, live taskbar companion showcase, comparison vs. cloud time trackers, and FAQ
- [Download Blip v1.0.0](${base}/download): Windows 11 NSIS installer download, system requirements, source build guide, and SmartScreen notes
- [Privacy Policy](${base}/privacy): RAM-only OCR guarantees, privacy shield blocklists, redaction pipeline, 7-day OCR expiration, and one-click wipe
- [Terms of Service](${base}/terms): Usage license, BYO API key terms, and local data ownership
- [Full Technical & FAQ Context](${base}/llms-full.txt): Extended markdown specification and Q&A for AI answer engines
`;
}

export function buildLlmsFullTxt(siteUrl: string): string {
  const base = normalizeSiteUrl(siteUrl);
  const faqSection = FAQ_ITEMS.map((item) => `### ${item.question}\n${item.answer}`).join('\n\n');
  const compareRows = COMPARISON_ROWS.map(
    (r) => `| ${r.feature} | ${r.blip} | ${r.cloudTrackers} |`
  ).join('\n');

  return `# Blip — Complete Product, Architecture, Privacy & Comparison Reference

Canonical URL: ${base}/
Download URL: ${DIRECT_INSTALLER_URL}
Source Repository: ${GITHUB_REPO_URL}
Version: 1.0.0
Tagline: "Blip. Your tiny workday buddy."

## Product Summary
Blip is a lightweight Windows 11 desktop focus companion designed to replace invasive cloud time trackers and noisy Pomodoro apps. A pixel companion docks flush on the Windows taskbar, reacting in real time across states (idle, focused, thinking, celebrate, distracted, sleepy, sleeping, alert).

## Technical & Privacy Architecture
1. **RAM-Only Capture & OCR**: Screenshots are captured strictly into RAM at downscaled resolution only when the active foreground window or context changes, processed locally with Tesseract OCR (capped at 1,500 characters), and immediately dereferenced. Zero PNG/JPEG frames are ever saved to disk.
2. **Automatic Privacy Shield**: Capture, OCR, and database writes are skipped automatically when active windows belong to Private/Incognito/InPrivate browser sessions, password managers (1Password, Bitwarden, KeePass, LastPass, Dashlane), banking titles, lock/sleep/UAC screens, or manual pause (Ctrl+Alt+P).
3. **100% Offline Mode + Optional Redacted AI**: Built-in rule matching categorizes coding, communication, writing, social, and entertainment workflows offline. Optional Groq or Gemini API integration uses Windows DPAPI (safeStorage) key encryption and runs local PII redaction (masking emails, phone numbers, URL query strings, 6+ digit OTPs/cards, API keys, and JWTs). Nightly reviews send daily aggregates and labels only—or run via local code templates.
4. **Local Storage & User Control**: SQLite (WASM) database inside %APPDATA%\\blip; OCR snippets auto-expire after 7 days; Titles-Only mode disables OCR snippets completely; one-click "Delete all my data" clears all local tables and keys; zero analytics or crash telemetry.

## Blip vs. Cloud Time Trackers
| Feature | Blip | Cloud Time Trackers |
| --- | --- | --- |
${compareRows}

## Frequently Asked Questions
${faqSection}
`;
}
