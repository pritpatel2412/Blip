import React, { useState } from 'react';
import { Download, Terminal, Shield, Check, Copy, ExternalLink, AlertCircle } from 'lucide-react';
import {
  APP_VERSION,
  DIRECT_INSTALLER_URL,
  RELEASES_LATEST_URL,
  GITHUB_REPO_URL
} from '../data/companions';
import { WebRoute } from '../components/Navbar';
import { ScrollReveal } from '../components/Motion';

interface DownloadPageProps {
  onNavigate: (route: WebRoute) => void;
}

export const DownloadPage: React.FC<DownloadPageProps> = ({ onNavigate }) => {
  const [copied, setCopied] = useState(false);

  const sourceCmd = `git clone ${GITHUB_REPO_URL}.git\ncd Blip\nnpm install\nnpm start`;

  const copyCommand = () => {
    navigator.clipboard?.writeText(sourceCmd);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <main style={{ padding: '56px 0 32px' }}>
      <div className="web-container" style={{ maxWidth: 880 }}>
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
          <span style={{ color: 'var(--ink)' }}>Download</span>
        </nav>
        <div className="framer-spotlight-violet spotlight-lift hero-stagger-1" style={{ marginBottom: 24 }}>
          <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.9, marginBottom: 8 }}>
            WINDOWS 11 (x64) · RELEASE v{APP_VERSION}
          </div>
          <h1 className="display-xl" style={{ marginBottom: 12 }}>
            Download MeetBlip (Blip Desktop).
          </h1>
          <p className="body-text" style={{ maxWidth: 640, marginBottom: 24 }}>
            Install MeetBlip (Blip Desktop) with the Windows 11 NSIS setup executable or run directly from MIT open
            source in under a minute. Zero paid subscriptions, zero tracking.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
            <a href={DIRECT_INSTALLER_URL} className="btn-primary">
              <Download size={16} /> Download Blip-Setup-{APP_VERSION}.exe
            </a>
            <a href={RELEASES_LATEST_URL} target="_blank" rel="noreferrer" className="btn-translucent">
              View Release Notes <ExternalLink size={14} />
            </a>
          </div>
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.88)', borderTop: '1px solid rgba(255,255,255,0.18)', paddingTop: 12 }}>
            <strong>New in v{APP_VERSION}:</strong> Generative OpenUI Nightly Recap (&ldquo;Blip Draws Your Day&rdquo; + Under the hood DSL inspector + Share PNG) · Scrubbable Day Replay timeline &amp; ConsentStore Call Awareness · Cropped window-rect WinRT OCR &amp; Battery Saver profile
          </div>
        </div>

        {/* System Requirements & Privacy Note */}
        <div className="two-col-grid hero-stagger-2" style={{ marginBottom: 24 }}>
          <div className="framer-card framer-card-hover">
            <h2 className="headline-sm" style={{ marginBottom: 12 }}>
              System Requirements
            </h2>
            <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14, color: 'var(--ink-muted)' }}>
              <li>• <strong style={{ color: 'var(--ink)' }}>OS:</strong> Windows 11 (64-bit)</li>
              <li>• <strong style={{ color: 'var(--ink)' }}>Memory:</strong> 302.1 MB 30m soak avg / 302–325 MB steady (&lt; 400 MB budget)</li>
              <li>• <strong style={{ color: 'var(--ink)' }}>CPU:</strong> 1.88% soak avg / 0.94% short idle median (4 ms p95 tick)</li>
              <li>• <strong style={{ color: 'var(--ink)' }}>AI Key:</strong> Optional free Groq or Gemini key (offline rules &amp; OpenUI templates included)</li>
            </ul>
          </div>

          <div className="framer-card framer-card-hover">
            <h2 className="headline-sm" style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Shield size={16} color="var(--semantic-success)" /> Local Data Guarantee
            </h2>
            <p className="body-text" style={{ fontSize: 14, color: 'var(--ink-muted)', marginBottom: 14 }}>
              All screenshots stay strictly in RAM for OCR and are deleted immediately. API keys are encrypted
              using Windows DPAPI (<code style={{ color: 'var(--ink)' }}>safeStorage</code>).
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/privacy')}
              className="framer-link"
              style={{ background: 'none', border: 'none', fontSize: 13 }}
            >
              Read full Privacy Policy →
            </button>
          </div>
        </div>

        {/* Run from Source */}
        <ScrollReveal>
          <div className="framer-card framer-card-hover" style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2 className="headline-sm" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Terminal size={16} /> Or run straight from source
            </h2>
            <button type="button" onClick={copyCommand} className="btn-secondary" style={{ padding: '7px 14px', fontSize: 12 }}>
              {copied ? <Check size={13} color="var(--semantic-success)" /> : <Copy size={13} />}
              {copied ? 'Copied' : 'Copy commands'}
            </button>
          </div>
          <pre
            style={{
              background: 'var(--canvas)',
              border: '1px solid var(--hairline-soft)',
              borderRadius: 'var(--rounded-md)',
              padding: 16,
              fontSize: 13,
              lineHeight: 1.6,
              color: 'var(--ink)',
              overflowX: 'auto'
            }}
          >
            {sourceCmd}
          </pre>
          </div>
        </ScrollReveal>

        {/* Code Signing & SmartScreen Advisory */}
        <div
          className="framer-card"
          style={{
            border: '1px solid rgba(251, 146, 60, 0.25)',
            display: 'flex',
            alignItems: 'flex-start',
            gap: 12
          }}
        >
          <AlertCircle size={18} color="#fb923c" style={{ flexShrink: 0, marginTop: 2 }} />
          <div className="caption-text" style={{ fontSize: 13, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div>
              <strong style={{ color: 'var(--ink)' }}>Code Signing Policy:</strong> Free code signing provided by{' '}
              <a href="https://signpath.io" target="_blank" rel="noreferrer" className="framer-link">
                SignPath.io
              </a>
              , using a certificate by{' '}
              <a href="https://signpath.org" target="_blank" rel="noreferrer" className="framer-link">
                SignPath Foundation
              </a>
              .
            </div>
            <div>
              <strong style={{ color: 'var(--ink)' }}>Windows SmartScreen / Application Control note:</strong> Earlier
              community builds may be unsigned. If Windows blocks running an unsigned{' '}
              <code style={{ color: 'var(--ink)' }}>.exe</code>, launch directly from source with{' '}
              <code style={{ color: 'var(--ink)' }}>npm start</code>.
            </div>
          </div>
        </div>
      </div>
    </main>
  );
};
