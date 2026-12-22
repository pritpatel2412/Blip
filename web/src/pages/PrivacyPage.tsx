import React from 'react';
import { ShieldCheck, Lock, EyeOff, Trash2, ArrowRight, ExternalLink } from 'lucide-react';
import { GITHUB_REPO_URL } from '../data/companions';
import { DISAMBIGUATION_STATEMENT, PRIVACY_QA_SECTIONS } from '../data/seo';
import type { WebRoute } from '../components/Navbar';
import { ScrollReveal } from '../components/Motion';

interface PrivacyPageProps {
  onNavigate?: (route: WebRoute) => void;
}

export const PrivacyPage: React.FC<PrivacyPageProps> = ({ onNavigate }) => {
  return (
    <main style={{ padding: '56px 0 32px' }}>
      <div className="web-container" style={{ maxWidth: 880 }}>
        <nav aria-label="Breadcrumb" className="breadcrumb-nav">
          <a
            href="/"
            onClick={(e) => {
              if (onNavigate) {
                e.preventDefault();
                onNavigate('/');
              }
            }}
            className="framer-link"
          >
            Overview
          </a>
          <span aria-hidden="true">/</span>
          <span style={{ color: 'var(--ink)' }}>Privacy</span>
        </nav>

        <header className="framer-spotlight-violet spotlight-lift hero-stagger-1" style={{ marginBottom: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, marginBottom: 8 }}>
            <ShieldCheck size={15} /> LOCAL-FIRST PRIVACY SPECIFICATION
          </div>
          <h1 className="display-xl" style={{ marginBottom: 12 }}>
            MeetBlip (Blip Desktop) Privacy &amp; Zero-Disk-Screenshot Model.
          </h1>
          <p className="body-text" style={{ maxWidth: 700, color: 'rgba(255,255,255,0.9)', marginBottom: 14 }}>
            MeetBlip (Blip Desktop) processes foreground window metadata and optional in-memory OCR locally on Windows 11,
            never writes screenshot images to disk, never logs keystrokes, and requires zero cloud accounts. Every claim
            below maps directly to auditable MIT open-source code.
          </p>
          <p className="caption-text" style={{ color: 'rgba(255,255,255,0.8)', fontSize: 12 }}>
            Updated December 22, 2026 (v1.0.9) · Applies to MeetBlip (Blip Desktop) &amp; meetblip.vercel.app
          </p>
        </header>

        <section aria-label="Direct privacy answers" className="hero-stagger-2" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {PRIVACY_QA_SECTIONS.map((sec, idx) => {
            const IconComp = idx === 0 ? EyeOff : idx === 1 ? ShieldCheck : idx === 2 ? Lock : Trash2;
            const iconColor =
              idx === 0
                ? '#a855f7'
                : idx === 1
                ? 'var(--accent-blue)'
                : idx === 2
                ? 'var(--semantic-success)'
                : '#fb7185';
            return (
              <ScrollReveal key={sec.id} delayMs={idx * 45}>
                <article id={sec.id} className="framer-card framer-card-hover">
                  <h2 className="headline-sm" style={{ marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <IconComp size={16} color={iconColor} /> {sec.question}
                  </h2>
                  <p className="body-text" style={{ marginBottom: sec.bullets ? 12 : 0 }}>
                    {sec.directAnswer}
                  </p>
                  {sec.bullets && (
                    <ul style={{ paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, color: 'rgba(255,255,255,0.82)', marginBottom: sec.codeRef ? 10 : 0 }}>
                      {sec.bullets.map((b) => (
                        <li key={b}>{b}</li>
                      ))}
                    </ul>
                  )}
                  {sec.codeRef && (
                    <div className="caption-text" style={{ fontSize: 12 }}>
                      Verified in source: <code style={{ color: 'var(--ink)' }}>{sec.codeRef}</code>
                    </div>
                  )}
                </article>
              </ScrollReveal>
            );
          })}

          <ScrollReveal delayMs={180}>
            <section className="framer-card framer-card-hover">
              <h2 className="headline-sm" style={{ marginBottom: 8 }}>
                Zero Website Analytics, Full Source Audit &amp; Entity Note
              </h2>
              <p className="body-text" style={{ fontSize: 14, color: 'rgba(255,255,255,0.82)', marginBottom: 12 }}>
                MeetBlip (Blip Desktop) collects zero advertising cookies, crash telemetry, or analytics on this website
                or inside the Windows 11 desktop client. Inspect every redaction pattern, SQLite table, and IPC channel on
                GitHub. {DISAMBIGUATION_STATEMENT}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer" className="btn-secondary">
                  <ExternalLink size={14} /> Audit Code on GitHub
                </a>
                {onNavigate && (
                  <button type="button" onClick={() => onNavigate('/architecture')} className="btn-secondary">
                    Explore Architecture <ArrowRight size={14} />
                  </button>
                )}
              </div>
            </section>
          </ScrollReveal>
        </section>
      </div>
    </main>
  );
};
