import React from 'react';
import { Cpu, ShieldCheck, Lock, Database, EyeOff, ArrowRight, Download } from 'lucide-react';
import { APP_VERSION, DIRECT_INSTALLER_URL, GITHUB_REPO_URL } from '../data/companions';
import type { WebRoute } from '../components/Navbar';
import { ScrollReveal } from '../components/Motion';

interface HowItWorksPageProps {
  onNavigate: (route: WebRoute) => void;
}

const DATA_BOUNDARIES = [
  {
    stage: '1. Local Window & RAM Capture',
    staysOnDevice: '100% in volatile RAM',
    detail:
      'Every 5 seconds (4–6 ms p95 tick latency), Blip queries the active foreground window title and executable via Win32 APIs. Screenshots are never taken on idle ticks, never written as PNG/JPEG files, and immediately discarded from memory.'
  },
  {
    stage: '2. Local WinRT & Tesseract OCR',
    staysOnDevice: 'Extracted text capped at 1,500 chars; auto-deleted after 7 days',
    detail:
      'When OCR cooldown permits (30s default), Windows 11 runs inbox WinRT Windows.Media.Ocr over an in-memory capture, falling back to offline bundled Tesseract OCR only when needed. Enable Titles-Only Mode to disable OCR completely.'
  },
  {
    stage: '3. redactText() Sanitization Boundary',
    staysOnDevice: 'Runs locally before any optional API request leaves your PC',
    detail:
      'Before optional batch classification or nightly summaries run, local regex patterns replace emails ([EMAIL]), phone numbers ([PHONE]), URLs with query strings ([URL_REDACTED]), API keys ([KEY_REDACTED]), JWTs ([TOKEN_REDACTED]), and 6+ digit numbers/OTPs ([NUMBER]).'
  },
  {
    stage: '4. Optional Cloud AI vs. 100% Offline Mode',
    staysOnDevice: 'Zero network calls without a key; optional calls go direct to Groq or Gemini',
    detail:
      'Without an API key, Blip runs 100% offline via deterministic rules and local summary templates. When a free Groq or Gemini key is supplied, keys are encrypted via Windows DPAPI (safeStorage), batch requests send redacted snippets for unknown windows every 5m, and nightly reviews send numeric daily aggregates only.'
  },
  {
    stage: '5. Local SQLite Storage (%APPDATA%\\blip)',
    staysOnDevice: '100% local SQLite database; 1-click full wipe',
    detail:
      'Activity segments, goals, summaries, and classification cache live in %APPDATA%\\blip\\blip.db via native better-sqlite3 WAL with composite indexes and statement caching (113 ms for 20k segment inserts, 0.8 ms timeline queries, and automatic sql.js WASM fallback). Settings exposes Last Payload Inspection and Delete all my data.'
  }
];

export const HowItWorksPage: React.FC<HowItWorksPageProps> = ({ onNavigate }) => {
  return (
    <main style={{ padding: '56px 0 32px' }}>
      <div className="web-container" style={{ maxWidth: 900 }}>
        <nav aria-label="Breadcrumb" className="breadcrumb-nav">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="framer-link"
          >
            Overview
          </a>
          <span aria-hidden="true">/</span>
          <span style={{ color: 'var(--ink)' }}>How It Works</span>
        </nav>

        <header className="framer-spotlight-magenta spotlight-lift hero-stagger-1" style={{ marginBottom: 28 }}>
          <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.9, marginBottom: 8 }}>
            VERIFIED TECHNICAL ARCHITECTURE · RAM-ONLY OCR
          </div>
          <h1 className="display-xl" style={{ marginBottom: 12 }}>
            How MeetBlip (Blip Desktop) Protects Every Frame.
          </h1>
          <p className="body-text" style={{ maxWidth: 680, color: 'rgba(255,255,255,0.9)', marginBottom: 22 }}>
            MeetBlip (Blip Desktop) privacy claims map directly to auditable MIT code. Inspect the exact boundary
            between volatile RAM OCR, local regex redaction, %APPDATA% SQLite persistence, and optional cloud AI
            requests.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <a href={DIRECT_INSTALLER_URL} className="btn-primary">
              <Download size={16} /> Download Blip v{APP_VERSION}
            </a>
            <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer" className="btn-translucent">
              Audit Source on GitHub <ArrowRight size={14} />
            </a>
          </div>
        </header>

        <section className="hero-stagger-2" style={{ display: 'flex', flexDirection: 'column', gap: 16, marginBottom: 28 }}>
          {DATA_BOUNDARIES.map((item, idx) => (
            <ScrollReveal key={item.stage} delayMs={idx * 45}>
              <article className="framer-card framer-card-hover">
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <h2 className="headline-sm">{item.stage}</h2>
                  <span
                    className="caption-text"
                    style={{
                      fontSize: 11,
                      padding: '4px 10px',
                      borderRadius: 'var(--rounded-pill)',
                      background: 'var(--canvas)',
                      border: '1px solid var(--hairline-soft)',
                      color: 'var(--semantic-success)'
                    }}
                  >
                    {item.staysOnDevice}
                  </span>
                </div>
                <p className="body-text" style={{ fontSize: 14, color: 'rgba(255,255,255,0.8)' }}>
                  {item.detail}
                </p>
              </article>
            </ScrollReveal>
          ))}
        </section>

        <ScrollReveal>
          <section className="two-col-grid" style={{ marginBottom: 28 }}>
            <div className="framer-card framer-card-hover">
              <EyeOff size={18} color="#a855f7" style={{ marginBottom: 10 }} />
              <h2 className="headline-sm" style={{ marginBottom: 8 }}>
                What Never Leaves Your Device
              </h2>
              <ul style={{ paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, color: 'rgba(255,255,255,0.8)' }}>
                <li>Screenshot images or thumbnails (never uploaded, never written to disk)</li>
                <li>Raw OCR text outside redacted classification fallback</li>
                <li>Password managers, Private/Incognito tabs, or banking windows</li>
                <li>Windows lock screen / UAC sessions or Ctrl+Alt+P paused periods</li>
                <li>DPAPI-encrypted Groq/Gemini API keys</li>
              </ul>
            </div>

            <div className="framer-card framer-card-hover">
              <Cpu size={18} color="var(--accent-blue)" style={{ marginBottom: 10 }} />
              <h2 className="headline-sm" style={{ marginBottom: 8 }}>
                Verify in Open Source
              </h2>
              <p className="body-text" style={{ fontSize: 14, color: 'var(--ink-muted)', marginBottom: 14 }}>
                Inspect <code style={{ color: 'var(--ink)' }}>src/capture/</code>,{' '}
                <code style={{ color: 'var(--ink)' }}>src/main/privacy/redactor.ts</code>, and{' '}
                <code style={{ color: 'var(--ink)' }}>src/db/database.ts</code> directly on GitHub under the MIT
                license.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer" className="btn-secondary">
                  <Database size={14} /> Audit Source on GitHub
                </a>
                <button type="button" onClick={() => onNavigate('/privacy')} className="framer-link" style={{ background: 'none', border: 'none', fontSize: 13 }}>
                  Full Privacy Policy <ArrowRight size={13} style={{ verticalAlign: 'middle' }} />
                </button>
              </div>
            </div>
          </section>
        </ScrollReveal>

        <ScrollReveal>
          <section className="framer-card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <ShieldCheck size={20} color="var(--semantic-success)" />
              <div>
                <div className="headline-sm">Ready to try privacy-first local tracking?</div>
                <div className="caption-text">Free forever · Windows 11 (x64) · Works 100% offline</div>
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <button type="button" onClick={() => onNavigate('/alternatives')} className="btn-secondary">
                <Lock size={14} /> Compare Alternatives
              </button>
              <a href={DIRECT_INSTALLER_URL} className="btn-primary">
                <Download size={15} /> Download Blip v{APP_VERSION}
              </a>
            </div>
          </section>
        </ScrollReveal>
      </div>
    </main>
  );
};
