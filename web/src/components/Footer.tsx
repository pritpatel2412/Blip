import React, { useState } from 'react';
import { GITHUB_REPO_URL } from '../data/companions';
import { DISAMBIGUATION_STATEMENT } from '../data/seo';
import { WebRoute } from './Navbar';
import FuzzyCritterFooter, { type Critter, type FooterColumn, type FooterLink } from './ui/fuzzy-critter-footer';

const FOOTER_ROUTE_MAP: Record<string, WebRoute> = {
  '/': '/',
  '/features': '/features',
  '/architecture': '/architecture',
  '/how-it-works': '/how-it-works',
  '/privacy': '/privacy',
  '/faq': '/faq',
  '/alternatives': '/alternatives',
  '/compare/activitywatch': '/compare/activitywatch',
  '/compare/rescuetime': '/compare/rescuetime',
  '/compare/manictime': '/compare/manictime',
  '/changelog': '/changelog',
  '/download': '/download',
  '/terms': '/terms'
};

interface FooterProps {
  onNavigate: (route: WebRoute) => void;
}

const MEETBLIP_FOOTER_COLUMNS: FooterColumn[] = [
  {
    title: 'Product',
    links: [
      { label: 'Overview', href: '/' },
      { label: 'Features', href: '/features' },
      { label: 'Changelog', href: '/changelog' },
      { label: 'Download', href: '/download' }
    ]
  },
  {
    title: 'Architecture',
    links: [
      { label: 'Architecture', href: '/architecture' },
      { label: 'Privacy', href: '/privacy' },
      { label: 'FAQ', href: '/faq' },
      { label: 'GitHub', href: GITHUB_REPO_URL }
    ]
  },
  {
    title: 'Compare',
    links: [
      { label: 'Alternatives', href: '/alternatives' },
      { label: 'vs ActivityWatch', href: '/compare/activitywatch' },
      { label: 'vs RescueTime', href: '/compare/rescuetime' },
      { label: 'vs ManicTime', href: '/compare/manictime' }
    ]
  }
];

const MEETBLIP_LEGAL_LINKS: FooterLink[] = [
  { label: 'Privacy', href: '/privacy' },
  { label: 'Terms', href: '/terms' },
  { label: 'llms.txt', href: '/llms.txt' }
];

const MEETBLIP_CRITTERS: Critter[] = [
  { shape: 'cloud', colors: ['#9333ea', '#e9d5ff'], eyes: 'dashes', size: 1.06 },
  { shape: 'flower', colors: ['#ea580c', '#fed7aa'], eyes: 'short', size: 0.88 },
  { shape: 'cube', colors: ['#d97706', '#fde68a'], eyes: 'pills', size: 1.16 },
  { shape: 'triangle', colors: ['#db2777', '#fbcfe8'], eyes: 'short', size: 1.04 },
  { shape: 'bean', colors: ['#059669', '#a7f3d0'], eyes: 'big', size: 0.96 },
  { shape: 'puff', colors: ['#0284c7', '#bae6fd'], eyes: 'pills', size: 0.96 }
];

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const [soundEnabled, setSoundEnabled] = useState(false);

  const handleLinkClick = (href: string, e: React.MouseEvent<HTMLAnchorElement>) => {
    const internal = FOOTER_ROUTE_MAP[href];
    if (!internal) return;
    e.preventDefault();
    onNavigate(internal);
  };

  return (
    <FuzzyCritterFooter
      wordmark="MeetBlip"
      name="MeetBlip (Blip Desktop)"
      tagline="Open-source, local-first AI focus companion for Windows 11."
      disambiguation={DISAMBIGUATION_STATEMENT}
      columns={MEETBLIP_FOOTER_COLUMNS}
      legal={MEETBLIP_LEGAL_LINKS}
      copyright="© 2026 MeetBlip (Blip Desktop) · MIT Open Source"
      critters={MEETBLIP_CRITTERS}
      sound={soundEnabled}
      onLinkClick={handleLinkClick}
      extraControls={
        <button
          type="button"
          className="fcf-again"
          aria-pressed={soundEnabled}
          onClick={() => setSoundEnabled((prev) => !prev)}
        >
          {soundEnabled ? 'Sound: On' : 'Sound: Off'}
        </button>
      }
    />
  );
};
