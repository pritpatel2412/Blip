export type ChangeKind = 'added' | 'fixed' | 'improved' | 'verified';

export interface ReleaseEntryItem {
  kind: ChangeKind;
  title: string;
  detail: string;
}

export interface ReleaseTrackItem {
  version: string;
  date: string;
  codename: string;
  badge: string;
  highlightMetric: string;
  accentHex: string;
  items: ReleaseEntryItem[];
}

export interface LockedFutureTrack {
  id: string;
  code: string;
  sealTag: string;
  statusLabel: string;
  maskWidths: number[];
}

/**
 * Shipped public v1 release history derived strictly from CHANGELOG.md (v1.0.0 - v1.0.9).
 */
export const SHIPPED_RELEASES: ReleaseTrackItem[] = [
  {
    version: '1.0.9',
    date: '2026-12-22',
    codename: 'Portable Build, Redacted Diagnostics & Keyboard-First UX',
    badge: 'Latest Release',
    highlightMetric: 'Portable EXE · 123/123 tests · Taskbar Progress',
    accentHex: '#0099ff',
    items: [
      {
        kind: 'added',
        title: 'Standalone Portable Windows Build',
        detail:
          'Ships Blip-Portable-1.0.9.exe alongside the standard NSIS installer so Blip can run directly on 64-bit Windows 11 without installation.'
      },
      {
        kind: 'added',
        title: 'On-Device Diagnostics & Redacted Bug Reporting',
        detail:
          'Added crash logging hooks, Tray -> Report a Bug, and a Settings diagnostics modal that redacts API keys, JWTs, emails, phone numbers, URLs, and 6+ digit numbers on-device before opening an email draft, copying, or viewing the log folder.'
      },
      {
        kind: 'added',
        title: 'Live Taskbar & Header Progress Indicators + Keyboard Shortcuts',
        detail:
          'Displays Windows taskbar and 3px header/Settings progress bars for update downloads and active focus sprints, plus Ctrl+1-6 tab switching, Ctrl+, Settings, tray accelerators, and an in-app ? shortcuts guide.'
      },
      {
        kind: 'improved',
        title: 'Themed Confirmation Dialogs, Status Toasts, Tooltips & User Manual',
        detail:
          'Replaced native browser confirm/alert prompts with dark in-app confirmation modals and status toasts, added shortcut-aware tooltips across controls, and published docs/USER_MANUAL.md.'
      }
    ]
  },
  {
    version: '1.0.8',
    date: '2026-12-15',
    codename: 'Blip Draws Your Day (OpenUI), Day Replay & Call Awareness',
    badge: 'OpenUI & Replay',
    highlightMetric: '1.88% soak CPU · 302.1 MB RAM · OpenUI + Replay',
    accentHex: '#0099ff',
    items: [
      {
        kind: 'added',
        title: 'Generative OpenUI Nightly Recap & "Under the hood" Inspector',
        detail:
          'Replaced the static Nightly text card with a lazy-loaded OpenUI component tree validated against strict AST/length/number-grounding rules, Groq SSE streaming (20s timeout, 3/day cap), adaptive offline templates, @SetFirstStep tomorrow planning, and an allowlisted Share PNG card.'
      },
      {
        kind: 'added',
        title: 'Scrubbable Day Replay & Windows ConsentStore Call Awareness',
        detail:
          'Added a lazy-loaded Replay timeline (20s Play/Pause scrubber + virtualized stream with 55–61 ms max longtask across 720 segments) reusing v1.0.7 one-click On-goal/Drift/Meeting rules, plus ~1.5 ms cached HKCU mic/camera ConsentStore call detection that keeps meetings neutral and silences drift nudges.'
      },
      {
        kind: 'improved',
        title: 'Cropped Window-Rect OCR, Narrow Skip & Battery Saver Profile',
        detail:
          'Crops WinRT capture to DWMWA_EXTENDED_FRAME_BOUNDS across 100%–200% DPI & multi-monitor setups, skips OCR on already-classified non-browser desktop apps (preserving browser post-OCR incognito scrubbing), caps LLM classification batches at 30, removes 3s nudge waits, strips OpenUI CDN tokens, and scales polling 1.5x/2x on battery.'
      },
      {
        kind: 'verified',
        title: '30m Soak Stability, Responsive Header & Installer Hash Parity',
        detail:
          'Verified 1.88% avg CPU, 302.1 MB avg RAM (+2.19 MB/hr), 4 ms p95 ticks, and 43/43 native WinRT OCR over a 30-minute soak alongside 0.94% short idle CPU and 120/120 automated tests.'
      }
    ]
  },
  {
    version: '1.0.7',
    date: '2026-12-11',
    codename: 'Blip Learns You & Fail-Closed Privacy',
    badge: 'Rule Learning',
    highlightMetric: '300 local rules · 10s undo · <0.05 ms',
    accentHex: '#0099ff',
    items: [
      {
        kind: 'added',
        title: 'One-Click Nudge & Timeline Corrections With 10s Undo',
        detail:
          'Correct any pet bubble or Live Activity Stream row with [On-goal] / [Drift] and [Fair] / [Not fair], optionally recalculate today only with 10s Undo, and search/edit up to 300 local rules under Settings -> My corrections.'
      },
      {
        kind: 'added',
        title: 'Idle Break Guard, Focus Loop Smoothing & Goal Templates',
        detail:
          'Freezes drift clocks across breaks and locks with a one-shot welcome-back grace after 10+ min away, smooths brief alt-tabs via a 105s ring buffer, and adds Coding / Writing / Studying / Design templates.'
      },
      {
        kind: 'added',
        title: 'Capture/OCR Denylist & Teach-Me Prompts',
        detail:
          'Added per-app OCR/screenshot exclusion for messaging, email, and finance apps while keeping metadata logs, bounded Teach-me prompts (<=3/day, 7d Skip snooze), lazy What Blip Learned card, and SHA256SUMS.txt.'
      },
      {
        kind: 'fixed',
        title: 'Fail-Closed Chromium UIA Shield & WinRT JSON Control-Char Fix',
        detail:
          'Forced the 200 ms / 40-node UIA privacy traversal cap to fail closed on timeouts or errors, and sanitized WinRT OCR C0 control bytes (such as 0x07 BEL) so native OCR avoids 12 s stalls and accidental Tesseract fallbacks.'
      }
    ]
  },
  {
    version: '1.0.6',
    date: '2026-12-09',
    codename: 'Year in Blips & Companion Palettes',
    badge: 'Activity Graph',
    highlightMetric: '53-week dark heatmap · 10 WCAG themes',
    accentHex: '#0099ff',
    items: [
      {
        kind: 'added',
        title: 'Year in Blips 53-Week Activity Heatmap',
        detail:
          'Lazy-loaded Dashboard tab rendering a 53-week Monday-start heatmap directly over existing local SQLite segments, goals, and daily summaries with zero schema migrations.'
      },
      {
        kind: 'added',
        title: 'Self-Calibrated Levels, Streaks & Share Card PNG',
        detail:
          'Added Focus minutes / Goals done toggle, quartile activity tiers (15m minimum), keyboard arrow navigation, clicked-day hourly drilldown, 7/14/30d milestones, and privacy-allowlisted PNG export.'
      },
      {
        kind: 'improved',
        title: '10 Companion-Matched Dark Palettes (WCAG AA)',
        detail:
          'Matched heatmap, day-panel, and export card accents to every companion (Mochi, Yuzu, Pip, Boba, Minty, Blinky, Bandit, Cosmo, Spore, Sir Pickle) at >= 3.0:1 / 4.5:1 contrast.'
      }
    ]
  },
  {
    version: '1.0.5',
    date: '2026-12-07',
    codename: 'Quiet Delta Auto-Updates',
    badge: 'Distribution',
    highlightMetric: '.blockmap delta updates · 0 startup block',
    accentHex: '#22c55e',
    items: [
      {
        kind: 'added',
        title: 'Background Update Checks via GitHub Releases',
        detail:
          'Integrated electron-updater 15s after launch and every 6h with quiet .blockmap delta downloads plus Restart & Install prompts in the bubble, Dashboard, and tray.'
      },
      {
        kind: 'added',
        title: 'In-App Update Controls & Network Reference',
        detail:
          'Added user toggles across Onboarding, Settings -> App & System, and Settings -> About Blip alongside explicit endpoint transparency in docs/NETWORK.md.'
      },
      {
        kind: 'fixed',
        title: 'Unified Setup Filenames & latest.yml SHA-512 Verification',
        detail:
          'Aligned NSIS output naming to Blip-Setup-${version}.exe across builds, web links, and CI signature checksum generation.'
      }
    ]
  },
  {
    version: '1.0.4',
    date: '2026-12-07',
    codename: 'Fair Focus Scoring & Offline Rules',
    badge: 'Accuracy',
    highlightMetric: 'Hourly switch scaling · offline dev rules',
    accentHex: '#a855f7',
    items: [
      {
        kind: 'fixed',
        title: 'Scaled Context-Switch Penalties Across Full Workdays',
        detail:
          'Normalized daily switch penalties by active hours in computeTodaySummaryFromDb() and excluded brief <10s Alt+Tab flyovers while keeping exact active-minute totals.'
      },
      {
        kind: 'improved',
        title: 'Expanded Offline Coding & Learning Rule Coverage',
        detail:
          'Added built-in offline classification keywords (deepseek, huggingface, vercel, supabase, cursor, windsurf, cloudflare, docker, react.dev, typescriptlang) without needing an API key.'
      },
      {
        kind: 'verified',
        title: 'Self-Contained Offline Windows Installer Runtime',
        detail:
          'Verified shipped installer bundles better-sqlite3, sql.js, tesseract.js + eng.traineddata.gz, and inbox PowerShell WinRT OCR with zero external runtime downloads.'
      }
    ]
  },
  {
    version: '1.0.3',
    date: '2026-12-07',
    codename: 'Stdin PowerShell Daemon Transport',
    badge: 'Reliability',
    highlightMetric: 'Bypassed 32KB Win32 CLI cap',
    accentHex: '#f59e0b',
    items: [
      {
        kind: 'fixed',
        title: 'Fixed Observing... Stall Caused by ENAMETOOLONG',
        detail:
          'Replaced long -EncodedCommand helper spawns (which exceeded Windows’s 32,767-character command limit) with a 105-character stdin bootstrap in activeWin.ts.'
      },
      {
        kind: 'verified',
        title: 'Added Helper Spawn Telemetry & Regression Tests',
        detail:
          'Added explicit PowerShell helper failure logging and automated capture.test.ts regression checks covering live active-window helper startup.'
      }
    ]
  },
  {
    version: '1.0.2',
    date: '2026-12-07',
    codename: 'UIA Incognito Shield & Live Scrubbing',
    badge: 'Privacy Hardening',
    highlightMetric: '0 ms cached repeat UIA ticks',
    accentHex: '#fb923c',
    items: [
      {
        kind: 'added',
        title: 'Windows UI Automation Incognito & InPrivate Guard',
        detail:
          'Detects Chrome Incognito, Edge InPrivate, Brave, Firefox Private Browsing, Opera, Vivaldi, and Arc even when window titles omit private labels, aborting WinRT OCR pre-capture.'
      },
      {
        kind: 'added',
        title: 'Live Post-OCR Blocklist Scrubbing & Multi-Delimiter Rules',
        detail:
          'Introduced parseBlocklistText() (comma, newline, semicolon) and automatic segment deletion if on-screen OCR reveals private-browsing banners or blocked keywords.'
      },
      {
        kind: 'fixed',
        title: 'Blocklist Save Flush & Self-Window Exclusion',
        detail:
          'Flushed Settings blocklist changes reliably (150 ms debounce + blur/unmount flush) and excluded Blip self-windows across dash normalization and process PID.'
      }
    ]
  },
  {
    version: '1.0.1',
    date: '2026-12-06',
    codename: 'WinRT OCR & Sub-400 MB Perf Engine',
    badge: 'Performance',
    highlightMetric: '2.27% idle CPU · ~315 MB RAM · 4-6 ms tick',
    accentHex: '#22d3ee',
    items: [
      {
        kind: 'added',
        title: 'Native Windows.Media.Ocr + Offline Fallback',
        detail:
          'Switched primary Windows OCR to native inbox WinRT Windows.Media.Ocr (~60 ms, zero renderer WASM heap) with automatic 3-minute idle teardown on fallback Tesseract.'
      },
      {
        kind: 'added',
        title: 'Native better-sqlite3 WAL, Indexes & Code Splitting',
        detail:
          'Moved hot queries to WAL-mode better-sqlite3 with composite indexes, statement cache, single-pass daily summaries, and React.lazy Dashboard/Settings splits.'
      },
      {
        kind: 'fixed',
        title: 'Scaled Display Bounds & Ctrl+Alt+R Rescue Shortcut',
        detail:
          'Added explicit overlay setBounds clamping for 100%-150%+ DPI Windows displays, display-change listeners, and Ctrl+Alt+R / tray reset actions.'
      }
    ]
  },
  {
    version: '1.0.0',
    date: '2026-12-02',
    codename: 'MeetBlip Public Launch',
    badge: 'Origin',
    highlightMetric: '10 pixel companions · 80 custom poses',
    accentHex: '#f472b6',
    items: [
      {
        kind: 'improved',
        title: 'MeetBlip Identity, NSIS Packaging & Safe UserData Migration',
        detail:
          'Established com.blip.app identity, automatic one-time migration from legacy pet-desktop databases (schema v2) preserving backups, and zero-telemetry local SQLite defaults.'
      },
      {
        kind: 'added',
        title: 'Taskbar Companions, Focus Sprints & Optional BYO AI Keys',
        detail:
          'Shipped 10 taskbar buddies across 8 behavioral poses, 25/50m sprints, regex PII redaction, DPAPI-encrypted optional Groq/Gemini keys, and one-click wipe.'
      }
    ]
  }
];

/**
 * Sealed placeholder tracks for upcoming unannounced R&D milestones.
 * Zero unshipped codenames, version numbers, or feature details exist in source or DOM.
 */
export const LOCKED_FUTURE_TRACKS: LockedFutureTrack[] = [
  {
    id: 'vault-01',
    code: 'FUTURE TRACK // 01',
    sealTag: 'SEALED · KEY REQUIRED',
    statusLabel: 'Encrypted — unlocks publicly on release day',
    maskWidths: [68, 92, 54]
  },
  {
    id: 'vault-02',
    code: 'FUTURE TRACK // 02',
    sealTag: 'CLASSIFIED · LOCAL R&D',
    statusLabel: 'Sealed — details hidden in public builds',
    maskWidths: [76, 84]
  },
  {
    id: 'vault-03',
    code: 'FUTURE TRACK // 03',
    sealTag: 'LOCKED · UPCOMING',
    statusLabel: 'Encrypted — staging slot reserved',
    maskWidths: [60, 88, 72]
  }
];
