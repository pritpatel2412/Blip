import React from 'react';
import { Cpu, Database, Download, ExternalLink, Lock, ShieldCheck } from 'lucide-react';
import { APP_VERSION, DIRECT_INSTALLER_URL, GITHUB_REPO_URL } from '../data/companions';
import { DISAMBIGUATION_STATEMENT, LICENSE_URL } from '../data/seo';
import type { WebRoute } from '../components/Navbar';
import { ScrollReveal } from '../components/Motion';

interface ArchitecturePageProps {
  onNavigate: (route: WebRoute) => void;
}

const PIPELINE_STAGES = [
  {
    id: 'stage-window',
    title: '1. Foreground-Window Polling & ConsentStore Call Awareness',
    summary:
      'Every 5 seconds (scaled 1.5x on battery via Electron powerMonitor), MeetBlip queries active foreground window metadata and cached HKCU ConsentStore mic/camera session flags (~1.5 ms) inside its persistent helper on Windows 11. Active calls classify neutrally as Meeting without ever accessing audio or transcripts.',
    modulePath: 'src/capture/activeWin.ts, captureManager.ts & callAwareness.ts',
    guarantee: '4 ms p95 tick · 0 keystroke or audio capture'
  },
  {
    id: 'stage-classify',
    title: '2. Deterministic Rules, 300 Personal Overrides & Day Replay',
    summary:
      'Windows match locally in <0.05 ms against rules.json, up to 300 user-taught On-goal/Drift/Meeting rules (edited cleanly via Timeline or scrubbable Day Replay with 10s Undo), and SQLite cache. Unknown batches sent to optional LLM providers cap strictly at 30 items.',
    modulePath: 'src/classify/classifier.ts, src/main/learn/ & DayReplayTab.tsx',
    guarantee: '100% offline rules · 55–61 ms Replay longtask'
  },
  {
    id: 'stage-ocr',
    title: '3. Cropped Window-Rect RAM OCR & Fail-Closed Privacy Shield',
    summary:
      'Captures crop to DWMWA_EXTENDED_FRAME_BOUNDS clamped to the multi-monitor virtual desktop in RAM for WinRT OCR (fallback offline Tesseract). Deterministic non-browser apps skip OCR to save CPU, while browsers retain OCR so post-OCR Private/Incognito and blocklist scrubbing always execute.',
    modulePath: 'src/capture/windowRect.ts, activeWin.ts & ocrWorker.ts',
    guarantee: '0 disk images · fail-closed 200 ms UIA · 43/43 WinRT'
  },
  {
    id: 'stage-redact',
    title: '4. Local SQLite Storage & Validated OpenUI Nightly Pipeline',
    summary:
      'Segments and summaries live in %APPDATA%\\blip\\blip.db via native better-sqlite3 WAL (sql.js fallback). Nightly OpenUI recaps run offline templates by default or optional DPAPI-encrypted Groq streaming behind AST/numbers validation and build-time CDN telemetry stripping.',
    modulePath: 'src/shared/openui/validator.ts, summaryManager.ts & vite.config.ts',
    guarantee: 'DPAPI safeStorage · 0 OpenUI CDN telemetry · Demo isolation'
  }
];

export const ArchitecturePage: React.FC<ArchitecturePageProps> = ({ onNavigate }) => {
  return (
    <main style={{ padding: '56px 0 32px' }}>
      <div className="web-container" style={{ maxWidth: 940 }}>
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
          <span style={{ color: 'var(--ink)' }}>Architecture</span>
        </nav>

        <header className="framer-spotlight-magenta spotlight-lift hero-stagger-1" style={{ marginBottom: 28 }}>
          <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.9, marginBottom: 8 }}>
            OPEN-SOURCE ARCHITECTURE · VERIFIABLE MIT CODE
          </div>
          <h1 className="display-xl" style={{ marginBottom: 12 }}>
            MeetBlip (Blip Desktop) Architecture &amp; Source Inspection.
          </h1>
          <p className="body-text" style={{ maxWidth: 720, color: 'rgba(255,255,255,0.92)', marginBottom: 22 }}>
            MeetBlip (Blip Desktop) is an open-source, MIT-licensed Electron, TypeScript, React, and SQLite application
            for 64-bit Windows 11. Every capture loop, redaction regex, OCR invocation, and optional AI request is
            publicly auditable on GitHub—zero proprietary cloud binaries or hidden telemetry.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer" className="btn-primary">
              <ExternalLink size={15} /> Inspect Source on GitHub
            </a>
            <a href={LICENSE_URL} target="_blank" rel="noreferrer" className="btn-translucent">
              MIT License
            </a>
            <a href={DIRECT_INSTALLER_URL} className="btn-translucent">
              <Download size={15} /> Download v{APP_VERSION}
            </a>
          </div>
        </header>

        <section aria-labelledby="pipeline-heading" className="hero-stagger-2" style={{ marginBottom: 28 }}>
          <h2 id="pipeline-heading" className="display-md" style={{ marginBottom: 10 }}>
            End-to-End Local Processing Pipeline on Windows 11
          </h2>
          <p className="body-text" style={{ color: 'var(--ink-muted)', marginBottom: 18 }}>
            Every focus signal passes strictly from foreground metadata polling through local rules, volatile RAM OCR,
            and on-device regex sanitization before touching disk storage or optional BYO LLM providers. You can build
            and verify each module locally via <code style={{ color: 'var(--ink)' }}>npm test</code>.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {PIPELINE_STAGES.map((stage, idx) => (
              <ScrollReveal key={stage.id} delayMs={idx * 40}>
                <article id={stage.id} className="framer-card framer-card-hover">
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                    <h3 className="headline-sm">{stage.title}</h3>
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
                      {stage.guarantee}
                    </span>
                  </div>
                  <p className="body-text" style={{ fontSize: 14, color: 'rgba(255,255,255,0.84)', marginBottom: 10 }}>
                    {stage.summary}
                  </p>
                  <div className="caption-text" style={{ fontSize: 12 }}>
                    Auditable module: <code style={{ color: 'var(--ink)' }}>{stage.modulePath}</code>
                  </div>
                </article>
              </ScrollReveal>
            ))}
          </div>
        </section>

        <ScrollReveal>
          <section aria-labelledby="stack-specs-heading" className="framer-card" style={{ marginBottom: 24 }}>
            <h2 id="stack-specs-heading" className="headline-sm" style={{ marginBottom: 10 }}>
              Verified Runtime Stack, Budgets &amp; Source Modules
            </h2>
            <p className="body-text" style={{ fontSize: 14, color: 'var(--ink-muted)', marginBottom: 16 }}>
              Built strictly for local responsiveness on midrange Windows 11 hardware (Dell Inspiron 14 5430 · Intel Core
              i5-1335U · 16 GB RAM, integrated graphics), MeetBlip enforces strict memory and CPU ceilings across both
              background tracking and UI rendering.
            </p>
            <dl className="two-col-grid" style={{ gap: 14 }}>
              <div style={{ background: 'var(--canvas)', padding: 14, borderRadius: 'var(--rounded-md)', border: '1px solid var(--hairline-soft)' }}>
                <dt className="caption-text" style={{ marginBottom: 4 }}>Desktop &amp; UI Stack</dt>
                <dd style={{ fontSize: 14, fontWeight: 500 }}>Electron 33, TypeScript, React 19 (Vite) — 100% open source</dd>
              </div>
              <div style={{ background: 'var(--canvas)', padding: 14, borderRadius: 'var(--rounded-md)', border: '1px solid var(--hairline-soft)' }}>
                <dt className="caption-text" style={{ marginBottom: 4 }}>Database Engine</dt>
                <dd style={{ fontSize: 14, fontWeight: 500 }}>Native better-sqlite3 (WAL + 64-stmt cache) &amp; sql.js fallback</dd>
              </div>
              <div style={{ background: 'var(--canvas)', padding: 14, borderRadius: 'var(--rounded-md)', border: '1px solid var(--hairline-soft)' }}>
                <dt className="caption-text" style={{ marginBottom: 4 }}>Measured Resource Footprint (v{APP_VERSION})</dt>
                <dd className="tnum" style={{ fontSize: 14, fontWeight: 500 }}>1.88% soak / 0.94% idle CPU · 302.1 MB soak RAM (&lt;400 MB cap)</dd>
              </div>
              <div style={{ background: 'var(--canvas)', padding: 14, borderRadius: 'var(--rounded-md)', border: '1px solid var(--hairline-soft)' }}>
                <dt className="caption-text" style={{ marginBottom: 4 }}>License &amp; Repository</dt>
                <dd style={{ fontSize: 14, fontWeight: 500 }}>
                  MIT License ·{' '}
                  <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer" className="framer-link">
                    github.com/pritpatel2412/Blip
                  </a>
                </dd>
              </div>
            </dl>
          </section>
        </ScrollReveal>

        <ScrollReveal>
          <section aria-labelledby="disambiguation-arch-heading" className="framer-card" style={{ marginBottom: 24 }}>
            <h2 id="disambiguation-arch-heading" className="headline-sm" style={{ marginBottom: 8 }}>
              Entity &amp; Open-Source Disambiguation
            </h2>
            <p className="body-text" style={{ fontSize: 14, color: 'rgba(255,255,255,0.84)' }}>
              {DISAMBIGUATION_STATEMENT}
            </p>
          </section>
        </ScrollReveal>

        <ScrollReveal>
          <section className="framer-card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Cpu size={20} color="var(--accent-blue)" />
              <div>
                <div className="headline-sm">Verify Privacy Controls or Compare Alternatives</div>
                <div className="caption-text">Inspect how zero-disk OCR and PII redaction compare across desktop trackers.</div>
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <button type="button" onClick={() => onNavigate('/privacy')} className="btn-secondary">
                <ShieldCheck size={14} /> Privacy Page
              </button>
              <button type="button" onClick={() => onNavigate('/compare/activitywatch')} className="btn-secondary">
                <Database size={14} /> vs ActivityWatch
              </button>
              <button type="button" onClick={() => onNavigate('/download')} className="btn-primary">
                <Lock size={14} /> Download v{APP_VERSION}
              </button>
            </div>
          </section>
        </ScrollReveal>
      </div>
    </main>
  );
};
