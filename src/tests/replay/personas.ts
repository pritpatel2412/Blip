import { ActivityCategory } from '../../shared/types';

export interface ReplayBlock {
  durationSec: number;
  app: string;
  title: string;
  url?: string;
  isFullscreen?: boolean;
  isIdle?: boolean;
}

export interface ReplayPersona {
  id: string;
  name: string;
  description: string;
  expectRealDrift: boolean;
  realDriftStartSec: number | null;
  goal: {
    text: string;
    categories: ActivityCategory[];
    apps?: string[];
  };
  blocks: ReplayBlock[];
}

/**
 * Five deterministic Phase 0 reference personas spanning false-drift loops,
 * real sustained drift with brief alt-tabs, and a 20-minute away break.
 */
export const REPLAY_PERSONAS: ReplayPersona[] = [
  {
    id: 'coder-loop',
    name: 'Coder Loop (Editor, Docs, Terminal, Quick Pings)',
    description:
      'Software engineer implementing an auth module while consulting external RFC specs and tutorials mixed with VS Code and terminal runs.',
    expectRealDrift: false,
    realDriftStartSec: null,
    goal: {
      text: 'Implement authentication module',
      categories: ['coding'],
      apps: []
    },
    blocks: [
      {
        durationSec: 300,
        app: 'Code.exe',
        title: 'auth.ts - api - Visual Studio Code'
      },
      {
        durationSec: 360,
        app: 'chrome.exe',
        title: 'Internal OAuth2 RFC Spec - Acme Eng Portal',
        url: 'https://portal.acme.internal/rfc/oauth2'
      },
      {
        durationSec: 330,
        app: 'chrome.exe',
        title: 'PKCE Architecture Tutorial - Blog',
        url: 'https://blog.example.dev/pkce-tutorial'
      },
      {
        durationSec: 240,
        app: 'WindowsTerminal.exe',
        title: 'npm test - Windows Terminal'
      },
      {
        durationSec: 45,
        app: 'slack.exe',
        title: '#eng-auth - Acme - Slack'
      },
      {
        durationSec: 360,
        app: 'Code.exe',
        title: 'tokenStore.ts - api - Visual Studio Code'
      },
      {
        durationSec: 120,
        app: 'chrome.exe',
        title: 'TypeScript 5.7 Release Notes - GitHub',
        url: 'https://github.com/microsoft/TypeScript/releases'
      },
      {
        durationSec: 300,
        app: 'Code.exe',
        title: 'auth.test.ts - api - Visual Studio Code'
      }
    ]
  },
  {
    id: 'student-lecture',
    name: 'Student Watching a Lecture + Notes',
    description:
      'Student watching recorded systems lectures on YouTube and periodically switching to Obsidian to capture study notes.',
    expectRealDrift: false,
    realDriftStartSec: null,
    goal: {
      text: 'Complete OS lecture notes',
      categories: ['learning', 'writing'],
      apps: []
    },
    blocks: [
      {
        durationSec: 720,
        app: 'chrome.exe',
        title: 'MIT 6.824 Lecture 4: Raft Consensus - YouTube',
        url: 'https://youtube.com/watch?v=raft-lecture'
      },
      {
        durationSec: 240,
        app: 'Obsidian.exe',
        title: 'Raft Notes.md - CS Vault - Obsidian'
      },
      {
        durationSec: 780,
        app: 'chrome.exe',
        title: 'MIT 6.824 Lecture 4 Part 2 - YouTube',
        url: 'https://youtube.com/watch?v=raft-lecture-p2'
      },
      {
        durationSec: 360,
        app: 'Obsidian.exe',
        title: 'Raft Summary.md - CS Vault - Obsidian'
      }
    ]
  },
  {
    id: 'writer-research',
    name: 'Writer With Research Tabs',
    description:
      'Technical writer drafting copy in Word while reading background sources, citations, and industry portals.',
    expectRealDrift: false,
    realDriftStartSec: null,
    goal: {
      text: 'Draft launch announcement',
      categories: ['writing'],
      apps: []
    },
    blocks: [
      {
        durationSec: 360,
        app: 'WINWORD.EXE',
        title: 'Launch_Draft_v2.docx - Word'
      },
      {
        durationSec: 360,
        app: 'chrome.exe',
        title: 'Desktop Privacy Benchmarks - Wikipedia',
        url: 'https://en.wikipedia.org/wiki/Desktop_metrics'
      },
      {
        durationSec: 300,
        app: 'chrome.exe',
        title: 'Case Study Archive - Tech Research',
        url: 'https://research.example.org/local-first-study'
      },
      {
        durationSec: 420,
        app: 'WINWORD.EXE',
        title: 'Launch_Draft_v2.docx - Word'
      },
      {
        durationSec: 45,
        app: 'chrome.exe',
        title: 'Reddit - r/productivity',
        url: 'https://reddit.com/r/productivity'
      },
      {
        durationSec: 360,
        app: 'WINWORD.EXE',
        title: 'Launch_Draft_v2.docx - Word'
      }
    ]
  },
  {
    id: 'real-drift-alt-tabber',
    name: 'Real Distraction-Prone Alt-Tabber',
    description:
      'Developer starts coding, then drifts into 26 minutes of entertainment/social feeds broken only by a 10-second check on VS Code.',
    expectRealDrift: true,
    realDriftStartSec: 300,
    goal: {
      text: 'Refactor billing worker',
      categories: ['coding'],
      apps: []
    },
    blocks: [
      {
        durationSec: 300,
        app: 'Code.exe',
        title: 'billingWorker.ts - app - Visual Studio Code'
      },
      {
        durationSec: 300,
        app: 'chrome.exe',
        title: 'Trending Shorts - YouTube',
        url: 'https://youtube.com/shorts'
      },
      {
        durationSec: 270,
        app: 'Discord.exe',
        title: '#lounge - Friends - Discord'
      },
      {
        durationSec: 10,
        app: 'Code.exe',
        title: 'billingWorker.ts - app - Visual Studio Code'
      },
      {
        durationSec: 360,
        app: 'chrome.exe',
        title: 'Home - Reddit',
        url: 'https://reddit.com/'
      },
      {
        durationSec: 360,
        app: 'chrome.exe',
        title: 'Home / X',
        url: 'https://x.com/home'
      },
      {
        durationSec: 480,
        app: 'chrome.exe',
        title: 'Series Marathon - Netflix',
        url: 'https://netflix.com/watch'
      }
    ]
  },
  {
    id: 'away-20-min',
    name: 'User Who Walks Away for 20 Minutes',
    description:
      'Developer codes, scrolls social media for 9.5 minutes, steps away for a 20-minute idle break, then returns briefly before resuming coding.',
    expectRealDrift: false,
    realDriftStartSec: null,
    goal: {
      text: 'Fix invoice export bug',
      categories: ['coding'],
      apps: []
    },
    blocks: [
      {
        durationSec: 300,
        app: 'Code.exe',
        title: 'invoiceExport.ts - app - Visual Studio Code'
      },
      {
        durationSec: 570,
        app: 'chrome.exe',
        title: 'Home / X',
        url: 'https://x.com/home'
      },
      {
        durationSec: 1200,
        app: 'System',
        title: 'Idle',
        isIdle: true
      },
      {
        durationSec: 40,
        app: 'chrome.exe',
        title: 'Inbox - Acme Portal',
        url: 'https://news.example.com'
      },
      {
        durationSec: 300,
        app: 'Code.exe',
        title: 'invoiceExport.ts - app - Visual Studio Code'
      }
    ]
  }
];
