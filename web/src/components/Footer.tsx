import React from 'react';
import { GITHUB_REPO_URL } from '../data/companions';
import { WebRoute } from './Navbar';

interface FooterProps {
  onNavigate: (route: WebRoute) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const linkStyle: React.CSSProperties = {
    color: 'var(--ink-muted)',
    textDecoration: 'none',
    fontSize: 13,
    fontWeight: 500
  };

  const handle = (e: React.MouseEvent, route: WebRoute) => {
    e.preventDefault();
    onNavigate(route);
  };

  return (
    <footer
      style={{
        borderTop: '1px solid var(--hairline-soft)',
        padding: '40px 0 48px',
        marginTop: 64
      }}
    >
      <div
        className="web-container"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 20
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <img
            src="/assets/brand/blip-logo-64.webp"
            alt="Blip official logo"
            width={28}
            height={28}
            style={{ width: 28, height: 28, borderRadius: 8 }}
          />
          <div>
            <div style={{ fontWeight: 600, fontSize: 14, letterSpacing: '-0.02em' }}>Blip Desktop</div>
            <div className="caption-text" style={{ fontSize: 12 }}>
              Privacy-first AI desktop companion for Windows 11.
            </div>
          </div>
        </div>

        <nav aria-label="Footer navigation" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 18 }}>
          <a href="/" onClick={(e) => handle(e, '/')} style={linkStyle}>
            Overview
          </a>
          <a href="/features" onClick={(e) => handle(e, '/features')} style={linkStyle}>
            Features
          </a>
          <a href="/how-it-works" onClick={(e) => handle(e, '/how-it-works')} style={linkStyle}>
            How It Works
          </a>
          <a href="/alternatives" onClick={(e) => handle(e, '/alternatives')} style={linkStyle}>
            Alternatives
          </a>
          <a href="/faq" onClick={(e) => handle(e, '/faq')} style={linkStyle}>
            FAQ
          </a>
          <a href="/download" onClick={(e) => handle(e, '/download')} style={linkStyle}>
            Download
          </a>
          <a href="/privacy" onClick={(e) => handle(e, '/privacy')} style={linkStyle}>
            Privacy Policy
          </a>
          <a href="/terms" onClick={(e) => handle(e, '/terms')} style={linkStyle}>
            Terms
          </a>
          <a href="/llms.txt" style={linkStyle}>
            llms.txt
          </a>
          <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer" style={linkStyle}>
            GitHub
          </a>
        </nav>
      </div>
    </footer>
  );
};
