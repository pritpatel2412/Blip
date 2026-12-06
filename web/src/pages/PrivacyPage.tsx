import React from 'react';
import { ShieldCheck, Lock, EyeOff, Trash2 } from 'lucide-react';
import { GITHUB_REPO_URL } from '../data/companions';
import type { WebRoute } from '../components/Navbar';
import { ScrollReveal } from '../components/Motion';

interface PrivacyPageProps {
  onNavigate?: (route: WebRoute) => void;
}

export const PrivacyPage: React.FC<PrivacyPageProps> = ({ onNavigate }) => {
  return (
    <main style={{ padding: '56px 0 32px' }}>
      <div className="web-container" style={{ maxWidth: 820 }}>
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
          <span style={{ color: 'var(--ink)' }}>Privacy Policy</span>
        </nav>
        <div className="framer-spotlight-violet spotlight-lift hero-stagger-1" style={{ marginBottom: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, marginBottom: 8 }}>
            <ShieldCheck size={15} /> PRIVACY POLICY
          </div>
          <h1 className="display-xl" style={{ marginBottom: 10 }}>
            Your screen stays on your PC.
          </h1>
          <p className="caption-text" style={{ color: 'rgba(255,255,255,0.82)', fontSize: 13 }}>
            Effective Date: December 2, 2026 · Applies to Blip Desktop & blip web pages
          </p>
        </div>

        <div className="hero-stagger-2" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <section className="framer-card framer-card-hover">
            <h2 className="headline-sm" style={{ marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
              <EyeOff size={16} color="#a855f7" /> 1. Zero Disk Screenshots & RAM-Only OCR
            </h2>
            <p className="body-text">
              Blip never writes screenshots or screen images to your hard drive, and never uploads images to any
              server. When window context changes, Blip captures a downscaled frame strictly in memory (RAM), extracts
              up to 1,500 characters of text locally using native Windows WinRT OCR (falling back to offline bundled
              Tesseract OCR when needed), and dereferences the image buffer immediately.
            </p>
          </section>

          <ScrollReveal>
            <section className="framer-card framer-card-hover">
              <h2 className="headline-sm" style={{ marginBottom: 10 }}>
                2. Automatic Privacy Shield & Blocklist
              </h2>
              <p className="body-text" style={{ marginBottom: 10 }}>
                Activity tracking is completely skipped — no screenshot, no OCR, and no database record — whenever:
              </p>
              <ul style={{ paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, color: 'rgba(255,255,255,0.84)' }}>
                <li>Private / Incognito / InPrivate browsing windows are active.</li>
                <li>Password managers (1Password, Bitwarden, KeePass, LastPass, Dashlane) or banking keywords are active.</li>
                <li>Windows is locked, sleeping, displaying a UAC prompt, or tracking is paused via <code style={{ color: 'var(--ink)' }}>Ctrl+Alt+P</code>.</li>
              </ul>
            </section>
          </ScrollReveal>

          <ScrollReveal delayMs={60}>
            <section className="framer-card framer-card-hover">
              <h2 className="headline-sm" style={{ marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Lock size={16} color="var(--semantic-success)" /> 3. Optional AI Cloud Requests & Local Redactor
              </h2>
              <p className="body-text" style={{ marginBottom: 10 }}>
                Blip works 100% offline using local rules and template summaries. If you optionally supply your own
                free Groq or Gemini API key:
              </p>
              <ul style={{ paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, color: 'rgba(255,255,255,0.84)' }}>
                <li>API keys are encrypted on your machine using Electron <code style={{ color: 'var(--ink)' }}>safeStorage</code> (Windows DPAPI).</li>
                <li>Before any text leaves your computer, Blip&apos;s local redactor masks emails, phone numbers, URLs with query strings, 6+ digit numbers (e.g. OTPs/card numbers), and API tokens/JWTs.</li>
                <li><strong>Titles-Only Mode</strong> disables OCR snippets entirely so only redacted app names and window titles are used.</li>
                <li>Nightly summaries send numeric daily aggregates and short labels only — never raw OCR text.</li>
                <li>You can inspect the exact redacted JSON payload last sent inside Settings at any time.</li>
              </ul>
            </section>
          </ScrollReveal>

          <ScrollReveal delayMs={100}>
            <section className="framer-card framer-card-hover">
              <h2 className="headline-sm" style={{ marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Trash2 size={16} color="#fb7185" /> 4. Data Retention, Deletion & Zero Telemetry
              </h2>
              <p className="body-text">
                Activity logs are stored locally inside your Windows <code style={{ color: 'var(--ink)' }}>%APPDATA%\blip</code>{' '}
                folder. OCR snippets auto-expire after 7 days, and clicking <strong>Delete all my data</strong> in
                Settings wipes local segments, goals, summaries, usage counters, classification cache, and stored API
                keys. Blip collects zero analytics, crash telemetry, or advertising cookies on either the desktop app
                or this website.
              </p>
            </section>
          </ScrollReveal>

          <ScrollReveal delayMs={140}>
            <section className="framer-card framer-card-hover">
              <h2 className="headline-sm" style={{ marginBottom: 8 }}>
                5. Questions & Source Audit
              </h2>
              <p className="body-text">
                Because Blip is open source, you can verify every privacy guarantee directly in the repository:{' '}
                <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer" className="framer-link">
                  github.com/pritpatel2412/Blip
                </a>
                .
              </p>
            </section>
          </ScrollReveal>
        </div>
      </div>
    </main>
  );
};
