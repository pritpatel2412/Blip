import React from 'react';
import { Download, ExternalLink, ArrowRight } from 'lucide-react';
import { APP_VERSION, DIRECT_INSTALLER_URL, RELEASES_LATEST_URL } from '../data/companions';
import type { WebRoute } from '../components/Navbar';
import { ChangelogSection } from '../components/ChangelogSection';

interface ChangelogPageProps {
  onNavigate: (route: WebRoute) => void;
}

export const ChangelogPage: React.FC<ChangelogPageProps> = ({ onNavigate }) => {
  return (
    <main style={{ padding: '56px 0 32px' }}>
      <div className="web-container" style={{ maxWidth: 1040 }}>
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
          <span style={{ color: 'var(--ink)' }}>Changelog</span>
        </nav>

        {/* Flat solid surface hero — zero gradients */}
        <header
          className="hero-stagger-1"
          style={{
            background: 'var(--surface-1)',
            border: '1px solid var(--hairline)',
            borderRadius: 'var(--rounded-xxl)',
            padding: 32,
            marginBottom: 32
          }}
        >
          <div
            className="tnum"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 12,
              fontWeight: 600,
              color: 'var(--accent-blue)',
              marginBottom: 10
            }}
          >
            PUBLIC RELEASE TRACKER · WINDOWS 11 · v{APP_VERSION}
          </div>
          <h1 className="display-xl" style={{ marginBottom: 12 }}>
            MeetBlip (Blip Desktop) Changelog &amp; Future Tracks.
          </h1>
          <p className="body-text" style={{ maxWidth: 700, color: 'var(--ink-muted)', marginBottom: 22 }}>
            Transparent version-by-version release notes for every shipped Windows 11 desktop build—covering generative
            OpenUI Nightly Recaps, Day Replay, ConsentStore Call Awareness, cropped WinRT OCR, UIA privacy shields,
            and Year in Blips—followed by locked slots for future tracks.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <a href={DIRECT_INSTALLER_URL} className="btn-primary">
              <Download size={16} /> Download Latest (v{APP_VERSION})
            </a>
            <a href={RELEASES_LATEST_URL} target="_blank" rel="noreferrer" className="btn-secondary">
              GitHub Releases <ExternalLink size={14} />
            </a>
            <button type="button" onClick={() => onNavigate('/architecture')} className="btn-secondary">
              Inspect Architecture <ArrowRight size={14} />
            </button>
          </div>
        </header>
      </div>

      <ChangelogSection mode="full" onNavigate={onNavigate} />
    </main>
  );
};
