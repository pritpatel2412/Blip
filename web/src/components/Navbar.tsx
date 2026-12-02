import React from 'react';
import { Download } from 'lucide-react';
import { DIRECT_INSTALLER_URL } from '../data/companions';

export type WebRoute = '/' | '/download' | '/privacy' | '/terms';

interface NavbarProps {
  currentRoute: WebRoute;
  onNavigate: (route: WebRoute) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentRoute, onNavigate }) => {
  const navLinkStyle = (active: boolean): React.CSSProperties => ({
    color: active ? 'var(--ink)' : 'var(--ink-muted)',
    textDecoration: 'none',
    fontSize: 13,
    fontWeight: 500,
    padding: '6px 12px',
    borderRadius: 'var(--rounded-pill)',
    background: active ? 'var(--surface-2)' : 'transparent',
    transition: 'color 0.14s ease, background 0.14s ease',
    cursor: 'pointer',
    border: 'none'
  });

  const handleNav = (e: React.MouseEvent, route: WebRoute) => {
    e.preventDefault();
    onNavigate(route);
  };

  return (
    <header
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 50,
        background: 'rgba(5, 5, 7, 0.82)',
        backdropFilter: 'blur(14px)',
        borderBottom: '1px solid var(--hairline-soft)'
      }}
    >
      <div
        className="web-container"
        style={{
          height: 64,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16
        }}
      >
        {/* Brand */}
        <a
          href="/"
          onClick={(e) => handleNav(e, '/')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            textDecoration: 'none',
            color: 'var(--ink)'
          }}
        >
          <img
            src="/assets/brand/blip-logo.png"
            alt="Blip official logo"
            width={30}
            height={30}
            style={{ width: 30, height: 30, borderRadius: 8 }}
          />
          <span style={{ fontWeight: 700, fontSize: 16, letterSpacing: '-0.025em' }}>Blip</span>
        </a>

        {/* Navigation Links */}
        <nav aria-label="Primary navigation" className="nav-links-desktop" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <a href="/" onClick={(e) => handleNav(e, '/')} style={navLinkStyle(currentRoute === '/')}>
            Overview
          </a>
          <a
            href="/download"
            onClick={(e) => handleNav(e, '/download')}
            style={navLinkStyle(currentRoute === '/download')}
          >
            Download
          </a>
          <a
            href="/privacy"
            onClick={(e) => handleNav(e, '/privacy')}
            style={navLinkStyle(currentRoute === '/privacy')}
          >
            Privacy
          </a>
          <a
            href="/terms"
            onClick={(e) => handleNav(e, '/terms')}
            style={navLinkStyle(currentRoute === '/terms')}
          >
            Terms
          </a>
        </nav>

        {/* Primary White Pill CTA */}
        <div className="header-cta-desktop" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <a
            href={DIRECT_INSTALLER_URL}
            className="btn-primary"
            style={{ padding: '9px 16px', fontSize: 13 }}
          >
            <Download size={14} /> Download
          </a>
        </div>
      </div>
    </header>
  );
};
