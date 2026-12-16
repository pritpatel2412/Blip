import React, { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { DIRECT_INSTALLER_URL } from '../data/companions';

export type WebRoute =
  | '/'
  | '/features'
  | '/how-it-works'
  | '/architecture'
  | '/privacy'
  | '/faq'
  | '/alternatives'
  | '/compare/activitywatch'
  | '/compare/rescuetime'
  | '/compare/manictime'
  | '/changelog'
  | '/download'
  | '/terms';

interface NavbarProps {
  currentRoute: WebRoute;
  onNavigate: (route: WebRoute) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentRoute, onNavigate }) => {
  const [scrolled, setScrolled] = useState(false);
  const progressRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId: number | null = null;

    const syncScroll = () => {
      rafId = null;
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      const pct = maxScroll > 0 ? Math.min(1, Math.max(0, y / maxScroll)) : 0;

      setScrolled((prev) => {
        const next = y > 16;
        return prev === next ? prev : next;
      });
      if (progressRef.current) {
        progressRef.current.style.setProperty('--scroll-progress', pct.toFixed(4));
        progressRef.current.style.opacity = y > 8 ? '1' : '0';
      }
    };

    const onScroll = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(syncScroll);
      }
    };

    syncScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [currentRoute]);

  const navLinkStyle = (active: boolean): React.CSSProperties => ({
    color: active ? 'var(--ink)' : 'var(--ink-muted)',
    textDecoration: 'none',
    fontSize: 13,
    fontWeight: 500,
    padding: '6px 11px',
    borderRadius: 'var(--rounded-pill)',
    background: active ? 'var(--surface-2)' : 'transparent',
    boxShadow: active ? 'inset 0 0.5px 0 rgba(255, 255, 255, 0.14)' : 'none',
    transition: 'color 0.16s ease, background 0.16s ease, transform 0.16s ease',
    cursor: 'pointer',
    border: 'none',
    whiteSpace: 'nowrap'
  });

  const handleNav = (e: React.MouseEvent, route: WebRoute) => {
    e.preventDefault();
    onNavigate(route);
  };

  return (
    <header className={`site-header${scrolled ? ' is-scrolled' : ''}`}>
      <div className="web-container header-inner">
        <a
          href="/"
          onClick={(e) => handleNav(e, '/')}
          className="brand-mark"
        >
          <img
            src="/assets/brand/blip-logo-64.webp"
            alt="MeetBlip (Blip Desktop) official companion logo"
            width={30}
            height={30}
            style={{ width: 30, height: 30, borderRadius: 8 }}
          />
          <span style={{ fontWeight: 700, fontSize: 15, letterSpacing: '-0.025em', whiteSpace: 'nowrap' }}>
            MeetBlip <span className="brand-subtitle" style={{ fontWeight: 500, fontSize: 12, color: 'var(--ink-muted)' }}>(Blip Desktop)</span>
          </span>
        </a>

        <nav aria-label="Primary navigation" className="nav-links-desktop" style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <a href="/" onClick={(e) => handleNav(e, '/')} style={navLinkStyle(currentRoute === '/')}>
            Overview
          </a>
          <a
            href="/features"
            onClick={(e) => handleNav(e, '/features')}
            style={navLinkStyle(currentRoute === '/features')}
          >
            Features
          </a>
          <a
            href="/architecture"
            onClick={(e) => handleNav(e, '/architecture')}
            style={navLinkStyle(currentRoute === '/architecture' || currentRoute === '/how-it-works')}
          >
            Architecture
          </a>
          <a
            href="/privacy"
            onClick={(e) => handleNav(e, '/privacy')}
            style={navLinkStyle(currentRoute === '/privacy')}
          >
            Privacy
          </a>
          <a
            href="/alternatives"
            onClick={(e) => handleNav(e, '/alternatives')}
            style={navLinkStyle(currentRoute === '/alternatives' || currentRoute.startsWith('/compare/'))}
          >
            Compare
          </a>
          <a href="/faq" onClick={(e) => handleNav(e, '/faq')} style={navLinkStyle(currentRoute === '/faq')}>
            FAQ
          </a>
          <a
            href="/changelog"
            onClick={(e) => handleNav(e, '/changelog')}
            style={navLinkStyle(currentRoute === '/changelog')}
          >
            Changelog
          </a>
          <a
            href="/download"
            onClick={(e) => handleNav(e, '/download')}
            style={navLinkStyle(currentRoute === '/download')}
          >
            Download
          </a>
        </nav>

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
      <div className="header-progress-track" aria-hidden="true">
        <div ref={progressRef} className="header-progress-bar" style={{ opacity: 0 }} />
      </div>
    </header>
  );
};
