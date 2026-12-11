import React from 'react';
import { GITHUB_REPO_URL } from '../data/companions';
import { DISAMBIGUATION_STATEMENT } from '../data/seo';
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
          flexDirection: 'column',
          gap: 24
        }}
      >
        <div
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
              alt="MeetBlip (Blip Desktop) official logo"
              width={28}
              height={28}
              style={{ width: 28, height: 28, borderRadius: 8 }}
            />
            <div>
              <div style={{ fontWeight: 600, fontSize: 14, letterSpacing: '-0.02em' }}>
                MeetBlip (Blip Desktop)
              </div>
              <div className="caption-text" style={{ fontSize: 12 }}>
                Open-source, local-first AI focus companion for Windows 11.
              </div>
            </div>
          </div>

          <nav aria-label="Footer navigation" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16 }}>
            <a href="/" onClick={(e) => handle(e, '/')} style={linkStyle}>
              Overview
            </a>
            <a href="/features" onClick={(e) => handle(e, '/features')} style={linkStyle}>
              Features
            </a>
            <a href="/privacy" onClick={(e) => handle(e, '/privacy')} style={linkStyle}>
              Privacy
            </a>
            <a href="/architecture" onClick={(e) => handle(e, '/architecture')} style={linkStyle}>
              Architecture
            </a>
            <a href="/faq" onClick={(e) => handle(e, '/faq')} style={linkStyle}>
              FAQ
            </a>
            <a href="/changelog" onClick={(e) => handle(e, '/changelog')} style={linkStyle}>
              Changelog
            </a>
            <a href="/compare/activitywatch" onClick={(e) => handle(e, '/compare/activitywatch')} style={linkStyle}>
              vs ActivityWatch
            </a>
            <a href="/compare/rescuetime" onClick={(e) => handle(e, '/compare/rescuetime')} style={linkStyle}>
              vs RescueTime
            </a>
            <a href="/compare/manictime" onClick={(e) => handle(e, '/compare/manictime')} style={linkStyle}>
              vs ManicTime
            </a>
            <a href="/download" onClick={(e) => handle(e, '/download')} style={linkStyle}>
              Download
            </a>
            <a href="/terms" onClick={(e) => handle(e, '/terms')} style={linkStyle}>
              Terms
            </a>
            <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer" style={linkStyle}>
              GitHub
            </a>
            <a href="/llms.txt" style={linkStyle}>
              llms.txt
            </a>
          </nav>
        </div>

        <p
          className="caption-text"
          style={{
            fontSize: 12,
            lineHeight: 1.55,
            color: 'var(--ink-muted)',
            borderTop: '1px solid var(--hairline-soft)',
            paddingTop: 16
          }}
        >
          {DISAMBIGUATION_STATEMENT}
        </p>
      </div>
    </footer>
  );
};
